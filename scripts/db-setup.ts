// Creates (or resets) all tables. Run: npm run db:setup
// Reads DATABASE_URL from .env (local Docker or Neon), or from the shell.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

// Same order Next.js uses: .env.local first (where `neon init` may write), then .env
for (const name of [".env.local", ".env"]) {
  const file = join(__dirname, "..", name);
  if (!process.env.DATABASE_URL && existsSync(file)) process.loadEnvFile(file);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  const host = new URL(url).hostname;
  console.log(`Setting up database on ${host} ...`);

  const client = new Client({ connectionString: url });
  await client.connect();
  const sql = readFileSync(join(__dirname, "..", "db", "schema.sql"), "utf8");
  await client.query(sql);
  await client.end();
  console.log("Database ready: 6 tables created.");
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
