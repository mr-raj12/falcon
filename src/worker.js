import { Worker } from 'bullmq';
import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  console.log('REDIS_URL is not set. Worker not started.');
  process.exit(0);
}

const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

const worker = new Worker(
  'stock_alerts',
  async (job) => {
    if (job.name === 'stock_depleted') {
      const { sku, name } = job.data;
      console.log(`[Alert] SKU: ${sku} (${name}) is out of stock. Initiating reorder workflow.`);
    }
  },
  { connection }
);

worker.on('completed', (job) => {
  console.log(`Job ${job.id} completed.`);
});

worker.on('failed', (job, error) => {
  console.error(`Job ${job?.id ?? 'unknown'} failed: ${error.message}`);
});

async function shutdown() {
  await Promise.allSettled([
    worker.close(),
    connection.quit()
  ]);
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown();
});

process.on('SIGTERM', () => {
  void shutdown();
});
