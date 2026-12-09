const fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const pg = require('../dist/config/Postgres');

// PREPARE resolves tables, columns, functions and parameter types without executing DML.
module.exports = async function validateSql(client) {
  const root = path.join(__dirname, '../src'),
    bindings = new Map(),
    queries = [];
  for (const name of fs
    .readdirSync(root, { recursive: true })
    .filter((p) => p.endsWith('.ts') && !p.endsWith('Postgres.ts'))) {
    const file = path.join(root, name),
      source = ts.createSourceFile(
        file,
        fs.readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
    function visit(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression)
      ) {
        if (
          node.expression.name.text === 'input' &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          const arg = node.arguments[1],
            key =
              ts.isCallExpression(arg) &&
              ts.isPropertyAccessExpression(arg.expression)
                ? arg.expression.name.text
                : ts.isPropertyAccessExpression(arg)
                  ? arg.name.text
                  : 'Int';
          const type = pg[key] ?? pg.Int;
          bindings.set(node.arguments[0].text, {
            type: typeof type === 'function' ? type() : type,
            value: null,
          });
        }
        if (node.expression.name.text === 'query' && node.arguments[0]) {
          const arg = node.arguments[0];
          if (
            ts.isStringLiteral(arg) ||
            ts.isNoSubstitutionTemplateLiteral(arg)
          )
            queries.push({ file, sql: arg.text });
          if (ts.isTemplateExpression(arg) && arg.templateSpans.every(span => ['condition', 'whereClause'].includes(span.expression.getText(source))))
            queries.push({
              file,
              sql:
                arg.head.text +
                arg.templateSpans.map((span) => span.literal.text).join(''),
            });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  let count = 0;
  for (const query of queries)
    for (const statement of pg.splitStatements(query.sql)) {
      if (/^\s*(BEGIN(?:\s+ISOLATION LEVEL\s+[A-Z ]+)?|COMMIT|ROLLBACK)\s*$/i.test(statement)) continue;
      try {
        const compiled = pg.compileQuery(statement, bindings),
          name = `migration_statement_${++count}`;
        await client.query(`PREPARE ${name} AS ${compiled.text}`);
        await client.query(`DEALLOCATE ${name}`);
      } catch (error) {
        throw new Error(`${path.basename(query.file)}: ${error.message}`, {
          cause: error,
        });
      }
    }
  return count;
};
