const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    'DATABASE_URL is missing! Check backend/.env before starting the server.'
  );
}

const useSsl =
  connectionString.includes('neon.tech') ||
  connectionString.includes('sslmode=require');

const pool = new Pool({
  connectionString,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
});

// Quick startup check (optional, logs the actual error immediately)
pool.query('SELECT NOW()')
  .then((res) => {
    console.log('Connected to PostgreSQL (Neon):', res.rows[0].now);
  })
  .catch((err) => {
    console.error('Database connection failed:', err.message);
  });

async function query(text, params = []) {
  return pool.query(text, params);
}

async function getClient() {
  return pool.connect();
}

module.exports = {
  pool,
  query,
  getClient,
};
