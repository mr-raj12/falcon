import { PrismaClient } from '@prisma/client';
import { ensureDatabaseDirectory, getDatabaseUrl } from '../src/databaseUrl.js';
import { deriveStatus } from '../src/itemModel.js';
import { syncPrismaEnvFile } from '../src/prismaEnv.js';

const adjectives = [
  'Rapid',
  'Prime',
  'Apex',
  'Nova',
  'Urban',
  'Ever',
  'Bold',
  'Summit',
  'Crystal',
  'Vector'
];

const nouns = [
  'Sensor',
  'Crate',
  'Valve',
  'Panel',
  'Battery',
  'Bracket',
  'Filter',
  'Harness',
  'Module',
  'Pump'
];

const categories = [
  'electronics',
  'hardware',
  'safety',
  'packaging',
  'mechanical',
  'maintenance'
];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFrom(list) {
  return list[randomInt(0, list.length - 1)];
}

function buildSeedItems(count = 12) {
  const usedSkus = new Set();
  const items = [];

  while (items.length < count) {
    const category = randomFrom(categories);
    const name = `${randomFrom(adjectives)} ${randomFrom(nouns)}`;
    const sku = `${category.slice(0, 3).toUpperCase()}-${randomInt(1000, 9999)}`;

    if (usedSkus.has(sku)) {
      continue;
    }

    usedSkus.add(sku);

    const quantity = randomInt(0, 40);

    items.push({
      sku,
      name,
      category,
      quantity,
      status: deriveStatus(quantity)
    });
  }

  return items;
}

export async function seedDatabase({
  prisma,
  databaseUrl,
  isFresh = false,
  count = 12
}) {
  if (!prisma) {
    throw new Error('A Prisma client instance is required.');
  }

  if (!Number.isInteger(count) || count <= 0) {
    throw new Error('Count must be a positive integer.');
  }

  if (isFresh) {
    await prisma.item.deleteMany();
  }

  const existingCount = await prisma.item.count();

  if (existingCount > 0 && !isFresh) {
    console.log(`Seed skipped. Database already has ${existingCount} item(s). Use --fresh to reseed.`);
    return;
  }

  const items = buildSeedItems(count);
  await prisma.item.createMany({ data: items });

  const summary = items.reduce((accumulator, item) => {
    accumulator[item.status] = (accumulator[item.status] ?? 0) + 1;
    return accumulator;
  }, {});

  console.log(`Seeded ${items.length} item(s) into ${databaseUrl}.`);
  console.log(`Status mix: ${JSON.stringify(summary)}`);
  console.log(`Example SKU: ${items[0].sku}`);
}

async function main() {
  const databaseUrl = getDatabaseUrl();
  process.env.DATABASE_URL = databaseUrl;
  ensureDatabaseDirectory(databaseUrl);
  syncPrismaEnvFile(databaseUrl);

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl
      }
    }
  });

  const isFresh = process.argv.includes('--fresh');
  const countArg = process.argv.find((arg) => arg.startsWith('--count='));
  const count = countArg ? Number(countArg.split('=')[1]) : 12;

  try {
    await seedDatabase({ prisma, databaseUrl, isFresh, count });
  } catch (error) {
    console.error('Failed to seed SQLite database.');
    console.error(error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith('seed.js')) {
  await main();
}
