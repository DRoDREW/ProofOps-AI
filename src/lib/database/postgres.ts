import pg from "pg";

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getDatabasePool() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_DB_PASSWORD) {
    return null;
  }

  if (!pool) {
    const project = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
    pool = new Pool({
      host: `db.${project}.supabase.co`,
      port: 5432,
      user: "postgres",
      password: process.env.SUPABASE_DB_PASSWORD,
      database: "postgres",
      ssl: { rejectUnauthorized: false },
      max: 5,
    });
  }

  return pool;
}
