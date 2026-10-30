/**
 * Run the schema against the Neon database.
 * Usage: node db/migrate.js
 * Requires DATABASE_URL in environment (or .env.local)
 */
require('./env');
const fs   = require('fs');
const path = require('path');
const { Client } = require('pg');

async function migrate() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  console.log('Running migration…');
  await client.query(schema);
  await client.end();
  console.log('Migration complete.');
}

migrate().catch(err => { console.error(err); process.exit(1); });
