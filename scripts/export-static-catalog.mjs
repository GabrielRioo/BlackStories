import { readFileSync } from "node:fs";

const migrationFiles = [
  "002_gameplay_api_and_seed.sql",
  "009_seed_50_original_true_cases.sql",
  "010_two_complete_editions.sql",
  "011_black_stories_2.sql",
  "012_o_ultimo_detalhe.sql",
];

function parseTuples(source) {
  const tuples = [];
  let tuple = null;
  let field = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];
    if (quoted) {
      if (char === "'" && next === "'") {
        field += "'";
        index += 1;
      } else if (char === "'") quoted = false;
      else field += char;
      continue;
    }
    if (char === "'") quoted = true;
    else if (char === "(" && tuple === null) {
      tuple = [];
      field = "";
    } else if (tuple && char === ",") {
      tuple.push(field.trim());
      field = "";
    } else if (tuple && char === ")") {
      tuple.push(field.trim());
      tuples.push(tuple);
      tuple = null;
      field = "";
    } else if (tuple) field += char;
  }
  return tuples;
}

function value(raw) {
  if (raw === "null") return null;
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (/^-?\d+$/.test(raw)) return Number(raw);
  return raw;
}

const editions = new Map();
const cards = new Map();
const localCovers = {
  "11111111-1111-4111-8111-111111111111": "/covers/casos-improvaveis.png",
  "44444444-4444-4444-8444-444444444444": "/covers/black-stories-2.png",
};
for (const file of migrationFiles) {
  const sql = readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8");
  const inserts = sql.matchAll(
    /insert\s+into\s+public\.(editions|cards)\s*\(([^)]*)\)\s*values\s*([\s\S]*?)\s*on\s+conflict[\s\S]*?;/gi,
  );
  for (const [, table, rawColumns, rawValues] of inserts) {
    const columns = rawColumns.split(",").map((column) => column.trim());
    for (const tuple of parseTuples(rawValues)) {
      const row = Object.fromEntries(columns.map((column, index) => [column, value(tuple[index])]));
      if (table.toLowerCase() === "editions") editions.set(row.id, row);
      else cards.set(`${row.edition_id}:${row.card_number}`, row);
    }
  }
}

const catalog = [...editions.values()]
  .filter((edition) => edition.status === "published")
  .map((edition) => ({
    id: edition.id,
    title: edition.title,
    description: edition.description,
    category: edition.category,
    age_rating: edition.age_rating,
    cover_url: edition.cover_url ?? localCovers[edition.id] ?? null,
    card_front_color: edition.card_front_color ?? "#e9e1d3",
    card_back_color: edition.card_back_color ?? "#a9362d",
    cards: [...cards.values()]
      .filter((card) => card.edition_id === edition.id && card.active !== false)
      .sort((a, b) => a.card_number - b.card_number)
      .map((card) => ({
        id: card.id ?? `${card.edition_id}:${card.card_number}`,
        card_number: card.card_number,
        title: card.title,
        prompt: card.prompt,
        solution: card.solution,
        front_color: edition.card_front_color ?? "#e9e1d3",
        back_color: edition.card_back_color ?? "#a9362d",
      })),
  }));

process.stdout.write(`${JSON.stringify(catalog, null, 2)}\n`);
