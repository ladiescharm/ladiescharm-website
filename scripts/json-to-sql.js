#!/usr/bin/env node
// json-to-sql.js
//
// Two subcommands:
//
//   node json-to-sql.js generate --input data.json --schema schema.sql [--output out.sql] [--start-ids '{"categories":1}']
//   node json-to-sql.js generate --input products.recategorized.json --schema schema.sql --output products.sql
//
// `generate` reads the table shape (columns, NOT NULL/default, foreign keys,
// insertion order) straight from schema.sql instead of a hardcoded table list,
// and prints/writes plain INSERT statements with explicit ids.
//
// `validate` checks data.json against the same parsed schema and reports
// missing required fields, type mismatches, and dangling variant_options
// references, without touching a database.
//
// Run with -h/--help for the full flag list.

'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { parseArgs } = require('node:util');

const { parseSchema, topologicalOrder, identityTables } = require('./schema-parser');
const { validateData } = require('./validator');

function printUsage() {
  console.error(`Usage:
  node json-to-sql.js generate --input <data.json> --schema <schema.sql> [options]
  node json-to-sql.js validate --input <data.json> --schema <schema.sql>

Options for "generate":
  -i, --input <file>        Path to the product JSON (default: data.json)
  -s, --schema <file>       Path to the CREATE TABLE SQL file (default: schema.sql)
  -o, --output <file>       Write SQL here instead of stdout
      --start-ids <json>    Inline JSON of starting ids, e.g. '{"categories":5,"products":40}'
      --start-ids-file <f>  Same, but read from a file
                            (if neither is given, you'll be prompted per table)

Options for "validate":
  -i, --input <file>        Path to the product JSON (default: data.json)
  -s, --schema <file>       Path to the CREATE TABLE SQL file (default: schema.sql)

  -h, --help                Show this message
`);
}

function parseCliArgs(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      input: { type: 'string', short: 'i', default: 'data.json' },
      schema: { type: 'string', short: 's', default: 'schema.sql' },
      output: { type: 'string', short: 'o' },
      'start-ids': { type: 'string' },
      'start-ids-file': { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  return { values, command: positionals[0] };
}

function sqlValue(v, pgType) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) {
    if (v.length === 0) {
      // Postgres can't infer the element type of a bare "ARRAY[]" literal —
      // cast it explicitly using the column's own type, taken from the schema.
      return `ARRAY[]::${pgType || 'text[]'}`;
    }
    return 'ARRAY[' + v.map((item) => sqlValue(item)).join(', ') + ']';
  }
  return `'${String(v).replace(/'/g, "''")}'`;
}

// Columns whose default populates them automatically (e.g. created_at default
// now()) are left out of the INSERT entirely — we never supply a value for them.
function isAutoColumn(col) {
  return !!(col.default && /now\(\)/i.test(col.default));
}

function loadJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadSchema(file) {
  const text = fs.readFileSync(file, 'utf8');
  const schema = parseSchema(text);
  if (Object.keys(schema.tables).length === 0) {
    throw new Error(`No "create table" statements found in ${file} — check the file/path.`);
  }
  return schema;
}

// --- normalize(): tolerate a couple of older/likely key-name variants so a
// stale JSON file doesn't silently produce an empty dump. ---
function normalize(data) {
  const rename = (obj, from, to) => {
    if (obj[to] === undefined && obj[from] !== undefined) {
      console.error(`  (warning: found legacy key "${from}", expected "${to}" — using it anyway)`);
      obj[to] = obj[from];
    }
  };
  for (const category of data.categories || []) {
    for (const product of category.products || []) {
      rename(product, 'images', 'product_images');
      rename(product, 'options', 'product_options');
      rename(product, 'variants', 'product_variants');
      for (const option of product.product_options || []) {
        rename(option, 'values', 'product_option_values');
        option.product_option_values = (option.product_option_values || []).map((v) =>
          typeof v === 'string' ? { value: v } : v
        );
      }
      for (const variant of product.product_variants || []) {
        rename(variant, 'images', 'variant_images');
        if (variant.options && !variant.variant_options) {
          console.error(`  (warning: found legacy key "options" on a variant, expected "variant_options" — using it anyway)`);
          variant.variant_options = Object.entries(variant.options).map(([name, value]) => ({ name, value }));
        }
      }
    }
  }
  return data;
}

function summarize(data) {
  let categories = 0, products = 0, images = 0, options = 0, values = 0, variants = 0, variantImages = 0;
  for (const category of data.categories || []) {
    categories++;
    for (const product of category.products || []) {
      products++;
      images += (product.product_images || []).length;
      for (const option of product.product_options || []) {
        options++;
        values += (option.product_option_values || []).length;
      }
      for (const variant of product.product_variants || []) {
        variants++;
        variantImages += (variant.variant_images || []).length;
      }
    }
  }
  console.error('Loaded from file:');
  console.error(`  categories: ${categories}, products: ${products}`);
  console.error(`  product_images: ${images}, product_options: ${options}, product_option_values: ${values}`);
  console.error(`  product_variants: ${variants}, variant_images: ${variantImages}`);
  if (products > 0 && images === 0 && options === 0 && variants === 0) {
    console.error('  (!) product(s) found but no nested images/options/variants — check the JSON\'s key names.');
  }
}

// A plain rl.question() loop drops input if several answers arrive in the same
// chunk (e.g. piped/scripted input) — this queues every line as it arrives so
// answers are never lost, whether typed one at a time or piped in all at once.
function makeAsker() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  const queue = [];
  const waiters = [];
  rl.on('line', (line) => {
    if (waiters.length) waiters.shift()(line);
    else queue.push(line);
  });
  return {
    ask(promptText) {
      process.stderr.write(promptText);
      return new Promise((resolve) => {
        if (queue.length) resolve(queue.shift());
        else waiters.push(resolve);
      });
    },
    close() {
      rl.close();
    },
  };
}

async function getStartingIds(tableNames, cliValues) {
  if (cliValues['start-ids']) return JSON.parse(cliValues['start-ids']);
  if (cliValues['start-ids-file']) return JSON.parse(fs.readFileSync(cliValues['start-ids-file'], 'utf8'));

  const asker = makeAsker();
  const starts = {};
  console.error('Starting id for each table (press Enter for 1):');
  for (const table of tableNames) {
    const answer = (await asker.ask(`  ${table}: `)).trim();
    const n = parseInt(answer, 10);
    starts[table] = Number.isFinite(n) && n > 0 ? n : 1;
  }
  asker.close();
  return starts;
}

// --- SQL generation, driven entirely by the parsed schema ---
//
// For every table except the variant_options junction, the row shape (which
// columns, in what order, which ones are skipped) comes straight from the
// schema. Two things can't be inferred from the SQL alone and stay explicit:
//   1. which JSON key nests under which parent (categories>products>... is a
//      fact about this JSON file, not something a CREATE TABLE encodes)
//   2. the variant_options junction, which links a variant to an option VALUE
//      by matching {name, value} back to a value declared earlier in the same
//      product — that matching logic is application-specific, not FK-derivable
function buildSql(data, schema, startIds) {
  const { tables } = schema;
  const nextId = { ...startIds };
  const take = (table) => nextId[table]++;
  const statements = [];

  function insertColumnsFor(tableName) {
    return tables[tableName].columns.filter((c) => !isAutoColumn(c));
  }

  function findParentFkColumn(tableName, parentTable) {
    const fk = tables[tableName].foreignKeys.find(
      (fk) => fk.referencedTable === parentTable && fk.columns.length === 1
    );
    return fk ? fk.columns[0] : null;
  }

  function insertRow(tableName, node, parent) {
    const id = take(tableName);
    const cols = insertColumnsFor(tableName);
    const parentFkCol = parent ? findParentFkColumn(tableName, parent.table) : null;

    const values = cols.map((col) => {
      if (col.isIdentity) return id;
      if (parentFkCol && col.name === parentFkCol) return parent.id;
      return sqlValue(node ? node[col.name] : undefined, col.type);
    });

    statements.push(
      `INSERT INTO ${tableName} (${cols.map((c) => c.name).join(', ')}) VALUES (${values.join(', ')});`
    );
    return id;
  }

  for (const category of data.categories || []) {
    const catId = insertRow('categories', category, null);

    for (const product of category.products || []) {
      const prodId = insertRow('products', product, { table: 'categories', id: catId });

      for (const img of product.product_images || []) {
        insertRow('product_images', img, { table: 'products', id: prodId });
      }

      // name -> value -> id, needed to resolve variant_options below
      const valueIdByOptionValue = {};
      for (const option of product.product_options || []) {
        const optId = insertRow('product_options', option, { table: 'products', id: prodId });
        valueIdByOptionValue[option.name] = {};
        for (const pov of option.product_option_values || []) {
          const valId = insertRow('product_option_values', pov, { table: 'product_options', id: optId });
          valueIdByOptionValue[option.name][pov.value] = valId;
        }
      }

      for (const variant of product.product_variants || []) {
        const varId = insertRow('product_variants', variant, { table: 'products', id: prodId });

        const optionPairs = (variant.variant_options || []).map(({ name, value }) => {
          const valId = valueIdByOptionValue[name] && valueIdByOptionValue[name][value];
          if (valId === undefined) {
            throw new Error(
              `Variant "${variant.sku}" references option "${name}: ${value}" which was not declared in this product's product_options`
            );
          }
          return `(${varId}, ${valId})`;
        });
        if (optionPairs.length) {
          statements.push(`INSERT INTO variant_options (variant_id, option_value_id) VALUES ${optionPairs.join(', ')};`);
        }

        for (const img of variant.variant_images || []) {
          insertRow('variant_images', img, { table: 'product_variants', id: varId });
        }
      }
    }
  }

  const lastUsedIds = {};
  for (const t of Object.keys(nextId)) lastUsedIds[t] = nextId[t] - 1;

  return { sql: statements.join('\n'), lastUsedIds };
}

async function runGenerate(values) {
  let data = loadJson(values.input);
  const schema = loadSchema(values.schema);

  data = normalize(data);
  summarize(data);

  // Only tables with their own auto-generated id need a "starting id"
  // (variant_options, a pure junction table, is naturally excluded).
  const idTables = topologicalOrder(schema.tables).filter((t) => identityTables(schema.tables).includes(t));
  const startIds = await getStartingIds(idTables, values);

  let result;
  try {
    result = buildSql(data, schema, startIds);
  } catch (err) {
    console.error(`\nError building SQL: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  if (values.output) {
    fs.writeFileSync(values.output, result.sql + '\n');
    console.error(`\nWrote SQL to ${values.output}`);
  } else {
    process.stdout.write(result.sql + '\n');
  }

  console.error('\nLast id used per table (start your next dump one above these):');
  for (const t of idTables) {
    console.error(`  ${t}: ${result.lastUsedIds[t]}`);
  }
}

function runValidate(values) {
  const data = loadJson(values.input);
  const schema = loadSchema(values.schema);

  if (Object.keys(schema.enums).length === 0) {
    console.error(
      '(note: schema file has no "create type ... as enum" statements, so enum columns like weight_unit/dimension_unit are only checked for being strings, not for allowed values)\n'
    );
  }

  const { valid, errors, warnings, counts } = validateData(data, schema);

  console.error('Checked:');
  for (const [table, count] of Object.entries(counts)) {
    console.error(`  ${table}: ${count}`);
  }

  if (warnings.length) {
    console.error(`\nWarnings (${warnings.length}):`);
    for (const w of warnings) console.error(`  - ${w}`);
  }

  if (errors.length) {
    console.error(`\nErrors (${errors.length}):`);
    for (const e of errors) console.error(`  - ${e}`);
    console.error('\nINVALID: fix the errors above before generating SQL.');
    process.exitCode = 1;
  } else {
    console.error('\nVALID: data.json matches the schema.');
  }
}

async function main() {
  const { values, command } = parseCliArgs(process.argv.slice(2));

  if (values.help || !command) {
    printUsage();
    process.exitCode = command ? 0 : 1;
    return;
  }

  if (command === 'generate') {
    await runGenerate(values);
  } else if (command === 'validate') {
    runValidate(values);
  } else {
    console.error(`Unknown command "${command}".\n`);
    printUsage();
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});