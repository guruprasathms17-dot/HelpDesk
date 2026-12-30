/**
 * Optional Node.js helper to apply schema migrations and seed.sql without needing `psql`.
 * Also replaces the placeholder bcrypt hash in seed.sql with a freshly generated
 * hash for the dev password "Password123!" so demo logins always work immediately.
 *
 * Usage: node src/migrations/run-migrations.js
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../config/db');

const PLACEHOLDER_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
const DEV_PASSWORD = process.env.SEED_PASSWORD || 'Password123!';

async function run() {
  try {
    const initSql = fs.readFileSync(path.join(__dirname, '001_init.sql'), 'utf8');
    const performanceAndTourSql = fs.readFileSync(
      path.join(__dirname, '002_performance_and_tour_pref.sql'),
      'utf8'
    );
    let seedSql = fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8');

    const freshHash = await bcrypt.hash(DEV_PASSWORD, 10);
    seedSql = seedSql.split(PLACEHOLDER_HASH).join(freshHash);

    console.log('Running 001_init.sql...');
    await db.query(initSql);

    console.log('Running 002_performance_and_tour_pref.sql...');
    await db.query(performanceAndTourSql);

    console.log('Running seed.sql...');
    await db.query(seedSql);

    console.log('Migrations and seed completed successfully!');
    console.log(`Demo account password: ${DEV_PASSWORD}`);
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await db.pool.end();
  }
}

run();
