import {
  Pool,
  types as pgTypes,
  type PoolClient,
  type PoolConfig,
  type QueryResult,
} from 'pg';

// Keep the existing request/result contract while executing native PostgreSQL SQL.
// Preserve JSON numbers within the app's safe range; larger values remain strings.
type SqlType = { cast: string; bit?: boolean };
export const Int: SqlType = { cast: 'integer' };
export const Bit: SqlType = { cast: 'smallint', bit: true };
export const Date: SqlType = { cast: 'date' };
export const DateTime2: SqlType = { cast: 'timestamp' };
export const MAX = -1;
export const NVarChar = (_length?: number): SqlType => ({ cast: 'text' });
export const VarChar = NVarChar;
export const Decimal = (_precision?: number, _scale?: number): SqlType => ({
  cast: 'numeric',
});
export const ISOLATION_LEVEL = {
  READ_COMMITTED: 'READ COMMITTED',
  SERIALIZABLE: 'SERIALIZABLE',
} as const;
type Binding = { type: SqlType; value: unknown };
const vietnamTimestamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export function pgTimestamp(value: globalThis.Date) {
  const parts = Object.fromEntries(
    vietnamTimestamp
      .formatToParts(value)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}.${String(value.getUTCMilliseconds()).padStart(3, '0')}`;
}

// Tokenization prevents substitution inside strings, comments and quoted identifiers.
const tokens =
  /'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\r\n]*|\/\*[\s\S]*?\*\/|\$([A-Za-z_]\w*)?\$[\s\S]*?\$\1\$|@[A-Za-z_]\w*|;/g;
export function compileQuery(text: string, bindings: Map<string, Binding>) {
  const values: unknown[] = [];
  const positions = new Map<string, number>();
  const query = text.replace(tokens, (token) => {
    if (!token.startsWith('@')) return token;
    const name = token.slice(1);
    const binding = bindings.get(name);
    if (!binding) throw new Error(`Missing SQL parameter: ${name}`);
    let position = positions.get(name);
    if (!position) {
      let value = binding.value ?? null;
      if (value instanceof globalThis.Date) {
        if (binding.type.cast === 'date')
          value = value.toISOString().slice(0, 10);
        else if (binding.type.cast === 'timestamp') value = pgTimestamp(value);
      }
      values.push(
        binding.type.bit && value !== null ? Number(Boolean(value)) : value,
      );
      position = values.length;
      positions.set(name, position);
    }
    return `$${position}::${binding.type.cast}`;
  });
  return { text: query, values };
}
export function splitStatements(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    if (match[0] !== ';') continue;
    const part = text.slice(start, match.index).trim();
    if (part) parts.push(part);
    start = match.index + 1;
  }
  const last = text.slice(start).trim();
  if (last) parts.push(last);
  return parts;
}
export class ConnectionPool {
  readonly native: Pool;
  connected = false;
  constructor(config: PoolConfig) {
    this.native = new Pool({
      max: 10,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      types: {
        getTypeParser(oid: number, format?: 'text' | 'binary') {
          if (format !== 'binary' && oid === 1114)
            return (value: string) =>
              new globalThis.Date(value.replace(' ', 'T') + '+07:00');
          if (format !== 'binary' && oid === 1082)
            return (value: string) => value;
          if (format !== 'binary' && oid === 20)
            return (value: string) =>
              Number.isSafeInteger(Number(value)) ? Number(value) : value;
          if (format !== 'binary' && oid === 1700)
            return (value: string) =>
              Number.isFinite(Number(value)) &&
              Math.abs(Number(value)) <= Number.MAX_SAFE_INTEGER / 100
                ? Number(value)
                : value;
          return pgTypes.getTypeParser(oid, format);
        },
      },
      ...config,
    });
    this.native.on('error', (error) =>
      console.error('PostgreSQL idle connection error:', error.message),
    );
  }
  async connect() {
    const client = await this.native.connect();
    try {
      await client.query('SELECT 1');
      this.connected = true;
    } finally {
      client.release();
    }
    return this;
  }
  request() {
    return new Request(this);
  }
  async close() {
    this.connected = false;
    await this.native.end();
  }
}
export class Transaction {
  client: PoolClient | null = null;
  constructor(readonly pool: ConnectionPool) {}
  async begin(level: string = ISOLATION_LEVEL.READ_COMMITTED) {
    if (
      !Object.values(ISOLATION_LEVEL).includes(
        level as typeof ISOLATION_LEVEL.READ_COMMITTED,
      )
    )
      throw new Error('Invalid isolation level');
    if (this.client) throw new Error('Transaction already started');
    const client = await this.pool.native.connect();
    try {
      await client.query(`BEGIN ISOLATION LEVEL ${level}`);
      this.client = client;
    } catch (error) {
      client.release();
      throw error;
    }
  }
  async commit() {
    if (!this.client) throw new Error('Transaction is not active');
    try {
      await this.client.query('COMMIT');
    } finally {
      this.client.release();
      this.client = null;
    }
  }
  async rollback() {
    if (!this.client) return;
    try {
      await this.client.query('ROLLBACK');
    } finally {
      this.client.release();
      this.client = null;
    }
  }
  request() {
    return new Request(this);
  }
}
export class Request {
  private readonly bindings = new Map<string, Binding>();
  constructor(private readonly owner: ConnectionPool | Transaction) {}
  input(name: string, value: unknown): this;
  input(
    name: string,
    type: SqlType | ((...args: number[]) => SqlType),
    value: unknown,
  ): this;
  input(name: string, typeOrValue: unknown, value?: unknown): this {
    const inferred = arguments.length === 2;
    const type: SqlType = inferred
      ? typeof typeOrValue === 'number'
        ? Int
        : NVarChar()
      : typeof typeOrValue === 'function'
        ? typeOrValue()
        : (typeOrValue as SqlType);
    this.bindings.set(name, { type, value: inferred ? typeOrValue : value });
    return this;
  }
  async query(text: string): Promise<{
    recordset: any[];
    recordsets: any[][];
    rowsAffected: number[];
  }> {
    const isTransaction = this.owner instanceof Transaction;
    const client = isTransaction
      ? this.owner.client
      : await this.owner.native.connect();
    if (!client) throw new Error('Transaction is not active');
    const statements = splitStatements(text);
    const implicit = !isTransaction && statements.length > 1;
    const results: QueryResult[] = [];
    try {
      if (implicit) await client.query('BEGIN');
      for (const statement of statements)
        results.push(
          await client.query(compileQuery(statement, this.bindings)),
        );
      if (implicit) await client.query('COMMIT');
      const recordsets = results
        .filter((result) => result.fields.length > 0)
        .map((result) => result.rows);
      return {
        recordset: recordsets[0] ?? [],
        recordsets,
        rowsAffected: results.map((result) => result.rowCount ?? 0),
      };
    } catch (error) {
      if (implicit) await client.query('ROLLBACK');
      throw error;
    } finally {
      if (!isTransaction) client.release();
    }
  }
}
