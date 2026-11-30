import fs from "node:fs";
import pg from "pg";

const env = {};
for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim();
}

const project = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const pool = new pg.Pool({
  host: `db.${project}.supabase.co`,
  port: 5432,
  user: "postgres",
  password: env.SUPABASE_DB_PASSWORD,
  database: "postgres",
  ssl: { rejectUnauthorized: false },
});

try {
  await pool.query(fs.readFileSync("supabase/seed.sql", "utf8"));
  const result = await pool.query(`
    select
      (select count(*) from organizations) as organizations,
      (select count(*) from assets) as assets,
      (select count(*) from incidents) as incidents,
      (select count(*) from information_schema.tables
       where table_schema = 'public' and table_name = 'profiles') as profiles_table,
      (select count(*) from storage.buckets
       where id = 'proofops-evidence') as bucket
  `);
  console.log(JSON.stringify(result.rows[0]));
} finally {
  await pool.end();
}
