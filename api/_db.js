/**
 * Shared PostgreSQL connection pool (Supabase).
 * Uses pg.Pool with Supabase's connection pooler for serverless compatibility.
 */
const { Pool } = require('pg');

let pool;
function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 3,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return pool;
}

/**
 * Run a query and return rows directly.
 * Usage:
 *   const rows = await query('SELECT * FROM users');
 *   const [user] = await query('SELECT * FROM users WHERE id = $1', [id]);
 */
async function query(text, params) {
  const p = getPool();
  const res = await p.query(text, params || []);
  return res.rows;
}

module.exports = { getPool, query };
