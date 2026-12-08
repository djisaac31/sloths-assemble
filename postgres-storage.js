const { Pool } = require('pg');

function postgresStorage(connectionString) {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
  pool.on('error', error => console.error('Database connection:', error.code || error.name));
  let ready;

  function initialize() {
    ready ||= pool.query('CREATE TABLE IF NOT EXISTS sloths_state (key text PRIMARY KEY, value jsonb NOT NULL)')
      .catch(error => {
        ready = null;
        throw error;
      });
    return ready;
  }

  async function read(key, initial) {
    await initialize();
    const result = await pool.query('SELECT value FROM sloths_state WHERE key = $1', [key]);
    return result.rows[0]?.value ?? initial;
  }

  async function update(key, initial, change) {
    await initialize();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('INSERT INTO sloths_state VALUES ($1, $2) ON CONFLICT DO NOTHING', [key, JSON.stringify(initial)]);
      const { rows } = await client.query('SELECT value FROM sloths_state WHERE key = $1 FOR UPDATE', [key]);
      const value = rows[0].value;
      const result = change(value);
      if (result !== false) {
        await client.query('UPDATE sloths_state SET value = $2 WHERE key = $1', [key, JSON.stringify(value)]);
      }
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  return { read, update };
}

module.exports = { postgresStorage };
