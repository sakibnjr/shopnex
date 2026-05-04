const dotenv = require('dotenv');

dotenv.config();

const dbSsl = String(process.env.DB_SSL || 'true').toLowerCase() === 'true';

const dbDiscrete = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || process.env.PGDATABASE || 'postgres',
  user: process.env.DB_USER || process.env.PGUSER,
  password:
    process.env.DB_PASSWORD !== undefined
      ? process.env.DB_PASSWORD
      : process.env.PGPASSWORD !== undefined
        ? process.env.PGPASSWORD
        : undefined,
};

const useDiscrete =
  Boolean(dbDiscrete.host) &&
  Boolean(dbDiscrete.user) &&
  dbDiscrete.password !== undefined &&
  dbDiscrete.password !== null;

const databaseUrlRaw = process.env.DATABASE_URL;
const databaseUrl =
  typeof databaseUrlRaw === 'string' && databaseUrlRaw.trim().length > 0
    ? databaseUrlRaw.trim()
    : undefined;

if (!useDiscrete && !databaseUrl) {
  throw new Error(
    'Database config missing: set DATABASE_URL, or DB_HOST + DB_USER + DB_PASSWORD (optional DB_NAME, DB_PORT).'
  );
}

if (!useDiscrete && databaseUrl) {
  try {
    new URL(databaseUrl);
  } catch {
    throw new Error(
      'DATABASE_URL is not a valid URL (often caused by ? or @ in the password). Remove DATABASE_URL and use DB_HOST, DB_USER, and DB_PASSWORD from the Supabase dashboard instead, or percent-encode the password in the URL (? → %3F, % → %25, @ → %40).'
    );
  }
}

const env = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: useDiscrete ? null : databaseUrl,
  dbSsl,
  db: {
    useDiscrete,
    ...dbDiscrete,
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
};

module.exports = env;
