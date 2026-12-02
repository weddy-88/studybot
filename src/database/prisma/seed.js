const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function seed() {
  const guildId = "100000000000000001";
  await prisma.guild.upsert({
    where: { id: guildId },
    create: { id: guildId, name: "Example Guild" },
    update: { name: "Example Guild" },
  });
  await prisma.guildSettings.upsert({
    where: { guildId },
    create: { guildId, locale: "en-US", prefix: "!" },
    update: {},
  });
  await prisma.featureFlag.upsert({
    where: { scope_key: { scope: guildId, key: "example-feature" } },
    create: { scope: guildId, guildId, key: "example-feature", enabled: true },
    update: { enabled: true },
  });
}

seed()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exitCode = 1;
  });
