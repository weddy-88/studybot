const { PrismaClient } = require("@prisma/client");
const { Redis } = require("ioredis");
const { loadEnv } = require("../app/env/env");

async function healthcheck() {
  const env = loadEnv();
  const prisma = new PrismaClient();
  try {
    await checkDatabase(prisma, env);
    if (env.ENABLE_JOBS) {
      const redis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
      await redis.connect();
      await redis.ping();
      await redis.quit();
    }
    console.log(`Healthy: database connected; jobs ${env.ENABLE_JOBS ? "connected" : "disabled"}.`);
  } finally {
    await prisma.$disconnect();
  }
}

async function checkDatabase(prisma, env) {
  if (env.DATABASE_URL.startsWith("mongodb://") || env.DATABASE_URL.startsWith("mongodb+srv://")) {
    await prisma.$runCommandRaw({ ping: 1 });
    return;
  }
  await prisma.$queryRaw`SELECT 1`;
}

healthcheck().catch((error) => {
  console.error("Healthcheck failed", error);
  process.exitCode = 1;
});
