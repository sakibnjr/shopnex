const { Pool } = require('pg');
const env = require('../config/env');

const ssl = env.dbSsl ? { rejectUnauthorized: false } : false;

function createPoolOptions() {
  if (env.db.useDiscrete) {
    return {
      host: env.db.host,
      port: env.db.port,
      database: env.db.database,
      user: env.db.user,
      password: env.db.password,
      ssl,
    };
  }

  return {
    connectionString: env.databaseUrl,
    ssl,
  };
}

module.exports = new Pool(createPoolOptions());
