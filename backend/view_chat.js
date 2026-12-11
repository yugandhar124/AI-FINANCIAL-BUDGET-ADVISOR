require('dotenv').config();
const { getPool } = require('./database/connection');

async function viewChat() {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT role, message, timestamp FROM chat_history ORDER BY timestamp ASC');
    console.log('--- CHAT HISTORY ---');
    rows.forEach(r => {
      console.log(`[${r.role.toUpperCase()}] (${r.timestamp}): ${r.message}\n`);
    });
  } catch (e) {
    console.error(e);
  }
  process.exit(0);
}
viewChat();
