const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');

// Disposable PostgreSQL cluster; never connects to the user's pgAdmin databases.
async function startPostgres() {
  const bin =
    process.env.PG_BIN ||
    (process.platform === 'win32'
      ? 'C:/Program Files/PostgreSQL/17/bin'
      : '/usr/lib/postgresql/17/bin');
  const executable = (name) =>
    path.join(bin, name + (process.platform === 'win32' ? '.exe' : ''));
  const prefix = path.join(os.tmpdir(), 'aftersales-pg-test-');
  const folder = fs.mkdtempSync(prefix);
  const password = randomBytes(24).toString('hex');
  const passwordFile = path.join(folder, 'password');
  fs.writeFileSync(passwordFile, password, { mode: 0o600 });
  const socket = net.createServer();
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const data = path.join(folder, 'data');
  const run = (args) =>
    execFileSync(executable('pg_ctl'), args, {
      windowsHide: true,
      encoding: 'utf8',
      stdio: 'ignore',
      timeout: 40000,
    });
  try {
    execFileSync(
      executable('initdb'),
      [
        '-D',
        data,
        '-U',
        'test_owner',
        '--encoding=UTF8',
        '--locale=C',
        '--auth=scram-sha-256',
        '--pwfile=' + passwordFile,
      ],
      { windowsHide: true, encoding: 'utf8', stdio: 'pipe' },
    );
    fs.unlinkSync(passwordFile);
    run([
      '-D',
      data,
      '-l',
      path.join(folder, 'server.log'),
      '-o',
      `-h 127.0.0.1 -p ${port} -c timezone=Asia/Ho_Chi_Minh`,
      '-w',
      '-t',
      '30',
      'start',
    ]);
  } catch (error) {
    throw new Error(
      `Could not start disposable PostgreSQL. Set PG_BIN to the PostgreSQL bin folder. ${error.stderr?.toString() || error.message}`,
    );
  }
  return {
    config: {
      host: '127.0.0.1',
      port,
      user: 'test_owner',
      password,
      database: 'postgres',
    },
    folder,
    stop() {
      run(['-D', data, '-m', 'fast', '-w', 'stop']);
      const resolved = fs.realpathSync(folder);
      if (
        !resolved.toLowerCase().startsWith(path.resolve(prefix).toLowerCase())
      )
        throw new Error('Unsafe temporary directory cleanup');
      fs.rmSync(resolved, { recursive: true, force: true });
    },
  };
}
module.exports = { startPostgres };
