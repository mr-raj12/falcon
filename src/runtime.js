import { Queue } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { ensureDatabaseDirectory, getDatabaseUrl } from './databaseUrl.js';
import { createItemRepository } from './repositories/itemRepository.js';
import { createAlertPublisher, createLoggingAlertPublisher } from './services/alerts.js';
import { createMemoryCache, createRedisCache } from './services/cache.js';

const redisUrl = process.env.REDIS_URL;
const databaseUrl = getDatabaseUrl();
ensureDatabaseDirectory(databaseUrl);

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: databaseUrl
    }
  }
});

let redis = null;
let queueConnection = null;
let queue = null;
let cache = createMemoryCache();
let alerts = createLoggingAlertPublisher();

if (redisUrl) {
  redis = new Redis(redisUrl);
  queueConnection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  queue = new Queue('stock_alerts', { connection: queueConnection });
  cache = createRedisCache(redis);
  alerts = createAlertPublisher(queue);
}

export const runtime = {
  prisma,
  redis,
  queueConnection,
  queue,
  repository: createItemRepository(prisma),
  cache,
  alerts
};

export async function shutdownRuntime() {
  const shutdownTasks = [prisma.$disconnect()];

  if (queue) {
    shutdownTasks.push(queue.close());
  }

  if (queueConnection) {
    shutdownTasks.push(queueConnection.quit());
  }

  if (redis) {
    shutdownTasks.push(redis.quit());
  }

  await Promise.allSettled(shutdownTasks);
}
