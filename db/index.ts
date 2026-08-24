import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

export function getDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is required. Add a Neon Postgres connection string in Vercel project settings and .env.local.',
    );
  }

  return drizzle(neon(connectionString), { schema });
}
