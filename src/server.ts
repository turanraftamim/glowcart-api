import { env } from './config/env.js';
import { createApp } from './app.js';
import { prisma } from './lib/prisma.js';

const app = createApp();

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`🚀 GlowCart API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  console.log(`📚 API docs: http://localhost:${env.PORT}/api/docs`);
});

// Graceful shutdown: stop accepting connections, finish in-flight requests, close DB pool.
const shutdown = (signal: string) => {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
