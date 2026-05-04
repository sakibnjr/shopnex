const fs = require('fs/promises');
const path = require('path');
const { pool } = require('../db/query');

async function run() {
  const schemaPath = path.join(__dirname, '../../sql/schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');

  await pool.query(sql);
  console.log('Migration complete: schema.sql applied.');
  await pool.end();
}

run().catch(async (error) => {
  console.error('Migration failed:', error.message);

  const hints = [];

  const msg = typeof error.message === 'string' ? error.message : '';

  if (msg.includes('Invalid URL')) {
    hints.push(
      'Hint: DATABASE_URL passwords with ?, #, @, or % break URL parsing — use DB_HOST + DB_USER + DB_PASSWORD instead, or percent-encode the password in DATABASE_URL (? → %3F, % → %25).'
    );
  }

  if (/ENETUNREACH|EHOSTUNREACH|Network is unreachable/i.test(msg)) {
    hints.push(
      'Hint: Supabase direct host db.<project-ref>.supabase.co is IPv6-first/only on many plans. If IPv6 is blocked on your network, use Supabase “Session pool” (Supavisor) from Dashboard → Connect → Session: host like aws-0-<REGION>.pooler.supabase.com port 5432, and user like postgres.<project-ref> (copy the exact values from the snippet).'
    );
  }

  for (const h of hints) console.error(h);

  await pool.end();
  process.exit(1);
});
