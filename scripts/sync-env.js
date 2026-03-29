import { getDatabaseUrl } from '../src/databaseUrl.js';
import { syncPrismaEnvFile } from '../src/prismaEnv.js';

const databaseUrl = getDatabaseUrl();
const envPath = syncPrismaEnvFile(databaseUrl);

console.log(`Synced Prisma env at ${envPath}`);
console.log(`DATABASE_URL=${databaseUrl}`);

