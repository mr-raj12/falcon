import { createApp } from './app.js';
import { runtime, shutdownRuntime } from './runtime.js';

const port = Number(process.env.PORT ?? 3000);
const app = createApp(runtime);

const server = app.listen(port, () => {
  console.log(`Inventory API listening on port ${port}`);
});

async function gracefulShutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully.`);

  server.close(async () => {
    await shutdownRuntime();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

