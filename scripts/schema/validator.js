// validator.js
//
// Validates the nested product JSON (categories -> products -> images/options/
// variants/...) against a schema parsed by schema-parser.js.
//
// Checks performed:
//   - every NOT NULL column (with no default) must be present and non-null
//   - present values must roughly match the Postgres column type
//   - enum columns (e.g. weight_unit) are checked against known values IF the
//     CREATE TYPE ... AS ENUM statement was present in the schema file — the
//     schema.sql you pasted only has the CREATE TABLE statements, so enum
//     membership can't be verified from it alone; add the CREATE TYPE
//     statements to the schema file if you want that check too
//   - every variant_options {name, value} pair must match a product_option
//     that was actually declared on that product (catches typos / stale
//     option references, same class of bug the old "legacy key" warnings caught)
//
// This does NOT connect to your database — it only checks the JSON's internal
// consistency against the shape described in the SQL file.

'use strict';

function pgTypeAllows(pgType, value, enums) {
  const type = pgType.toLowerCase().trim();

  if (type.endsWith('[]')) return Array.isArray(value);

  if (/^(bigint|integer|smallint|int2|int4|int8|serial|bigserial)$/.test(type)) {
    return typeof value === 'number' && Number.isInteger(value);
  }
  if (/^(real|double precision|numeric|decimal|float4|float8)/.test(type)) {
    return typeof value === 'number';
  }
  if (type === 'boolean' || type === 'bool') {
    return typeof value === 'boolean';
  }
  if (/^(text|character varying|varchar|char|character|uuid|date|time|timestamp)/.test(type)) {
    return typeof value === 'string';
  }

  // Custom/enum type, e.g. "public.weight_unit" -> "weight_unit"
  const bareType = pgType.replace(/^public\./i, '');
  if (enums[bareType]) {
    return typeof value === 'string' && enums[bareType].includes(value);
  }
  return typeof value === 'string'; // best-effort default for unrecognized custom types
}

function checkRow(tableName, tableSchema, node, path, enums, errors, skipColumns) {
  if (!tableSchema) {
    errors.push(`${path}: no table named "${tableName}" found in schema`);
    return;
  }
  for (const col of tableSchema.columns) {
    if (skipColumns.includes(col.name) || col.isIdentity) continue;

    const has = Object.prototype.hasOwnProperty.call(node, col.name);
    const value = node[col.name];
    const isRequired = !col.nullable && col.default === null;

    if (isRequired && (!has || value === null || value === undefined)) {
      errors.push(`${path}: missing required field "${col.name}" (${tableName} has it NOT NULL, no default)`);
      continue;
    }
    if (has && value !== null && value !== undefined) {
      if (!pgTypeAllows(col.type, value, enums)) {
        errors.push(`${path}: field "${col.name}" should be ${col.type}, got ${JSON.stringify(value)}`);
      }
    }
  }
}

function validateData(data, schema) {
  const { tables, enums } = schema;
  const errors = [];
  const warnings = [];
  const counts = {
    categories: 0, products: 0, product_images: 0, product_options: 0,
    product_option_values: 0, product_variants: 0, variant_images: 0, variant_options: 0,
  };

  if (!data || !Array.isArray(data.categories)) {
    errors.push('Root: expected a "categories" array');
    return { valid: false, errors, warnings, counts };
  }

  data.categories.forEach((category, ci) => {
    const cpath = `categories[${ci}]${category.name ? ` (${category.name})` : ''}`;
    counts.categories++;
    checkRow('categories', tables.categories, category, cpath, enums, errors, ['parent_id']);

    if (category.products !== undefined && !Array.isArray(category.products)) {
      errors.push(`${cpath}: "products" must be an array`);
    }

    (category.products || []).forEach((product, pi) => {
      const ppath = `${cpath} > products[${pi}]${product.name ? ` (${product.name})` : ''}`;
      counts.products++;
      checkRow('products', tables.products, product, ppath, enums, errors, ['category_id']);

      (product.product_images || []).forEach((img, ii) => {
        counts.product_images++;
        checkRow('product_images', tables.product_images, img, `${ppath} > product_images[${ii}]`, enums, errors, ['product_id']);
      });

      // name -> Set(declared values), used to sanity-check variant_options below
      const declaredOptionValues = {};
      (product.product_options || []).forEach((option, oi) => {
        const opath = `${ppath} > product_options[${oi}]${option.name ? ` (${option.name})` : ''}`;
        counts.product_options++;
        checkRow('product_options', tables.product_options, option, opath, enums, errors, ['product_id']);

        declaredOptionValues[option.name] = new Set();
        (option.product_option_values || []).forEach((pov, vi) => {
          counts.product_option_values++;
          checkRow('product_option_values', tables.product_option_values, pov, `${opath} > product_option_values[${vi}]`, enums, errors, ['option_id']);
          if (pov && pov.value !== undefined) declaredOptionValues[option.name].add(pov.value);
        });
      });

      const usedOptionNames = new Set();
      (product.product_variants || []).forEach((variant, vi) => {
        const vpath = `${ppath} > product_variants[${vi}]${variant.sku ? ` (${variant.sku})` : ''}`;
        counts.product_variants++;
        checkRow('product_variants', tables.product_variants, variant, vpath, enums, errors, ['product_id']);

        (variant.variant_options || []).forEach((vo, oi) => {
          counts.variant_options++;
          const opath = `${vpath} > variant_options[${oi}]`;
          if (!vo || !vo.name || vo.value === undefined) {
            errors.push(`${opath}: needs both "name" and "value"`);
            return;
          }
          usedOptionNames.add(vo.name);
          if (!declaredOptionValues[vo.name]) {
            errors.push(`${opath}: option "${vo.name}" isn't declared in this product's product_options`);
          } else if (!declaredOptionValues[vo.name].has(vo.value)) {
            errors.push(`${opath}: value "${vo.value}" isn't declared for option "${vo.name}" (check for a typo)`);
          }
        });

        (variant.variant_images || []).forEach((img, ii) => {
          counts.variant_images++;
          checkRow('variant_images', tables.variant_images, img, `${vpath} > variant_images[${ii}]`, enums, errors, ['variant_id']);
        });
      });

      Object.keys(declaredOptionValues).forEach((optName) => {
        if (!usedOptionNames.has(optName)) {
          warnings.push(`${ppath}: option "${optName}" is declared but no variant references it`);
        }
      });
    });
  });

  return { valid: errors.length === 0, errors, warnings, counts };
}

module.exports = { validateData, pgTypeAllows };