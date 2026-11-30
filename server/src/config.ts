import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, '../../.env') });

export const config = {
  port: Number(process.env.PORT || 5601),
  databaseUrl: process.env.DATABASE_URL || 'postgres://clinic:clinic@localhost:55433/clinic',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
};
