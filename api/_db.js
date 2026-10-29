/**
 * Shared Neon database client.
 * Neon's serverless driver uses HTTP under the hood — no persistent TCP connection
 * needed, so it works perfectly inside Vercel's serverless functions.
 */
const { neon } = require('@neondatabase/serverless');

let _sql;
function getDb() {
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}

module.exports = { getDb };
