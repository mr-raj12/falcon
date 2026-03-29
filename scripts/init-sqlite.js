import { ensureDatabaseDirectory, getDatabaseUrl } from '../src/databaseUrl.js';
import { syncPrismaEnvFile } from '../src/prismaEnv.js';
import { seedDatabase } from './seed.js';

const databaseUrl = getDatabaseUrl();
process.env.DATABASE_URL = databaseUrl;
ensureDatabaseDirectory(databaseUrl);
syncPrismaEnvFile(databaseUrl);
const { PrismaClient } = await import('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: databaseUrl
    }
  }
});

const createTableSql = `
  CREATE TABLE IF NOT EXISTS "Item" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "quantity_check" CHECK ("quantity" >= 0),
    CONSTRAINT "status_allowed_check" CHECK ("status" IN ('available', 'low_stock', 'out_of_stock')),
    CONSTRAINT "status_matches_quantity_check" CHECK (
      ("quantity" = 0 AND "status" = 'out_of_stock')
      OR ("quantity" BETWEEN 1 AND 10 AND "status" = 'low_stock')
      OR ("quantity" > 10 AND "status" = 'available')
    )
  );
`;

const createIndexSql = `
  CREATE INDEX IF NOT EXISTS "idx_items_active_status"
  ON "Item" ("status")
  WHERE "status" IN ('available', 'low_stock');
`;

try {
  await prisma.$executeRawUnsafe(createTableSql);
  await prisma.$executeRawUnsafe(createIndexSql);
  console.log(`SQLite database initialized at ${databaseUrl}`);
  await seedDatabase({ prisma, databaseUrl });
} catch (error) {
  console.error('Failed to initialize SQLite database.');
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
