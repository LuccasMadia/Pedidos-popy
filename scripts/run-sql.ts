import { readFileSync } from "fs";
import { pool } from "../src/lib/db";

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error("Usage: npx tsx scripts/run-sql.ts <path/to/file.sql>");
    process.exit(1);
  }
  const sql = readFileSync(filePath, "utf-8");
  const result = await pool.query(sql);
  // Multi-statement SQL strings resolve to an array of results (one per statement) instead of a single result object.
  const results = Array.isArray(result) ? result : [result];
  const withRows = results.filter((r) => r.rows.length > 0);
  if (withRows.length > 0) {
    for (const r of withRows) console.table(r.rows);
  } else {
    console.log(`Applied ${filePath}`);
  }
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
