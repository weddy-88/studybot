function inTransaction(prisma, operation) {
  return prisma.$transaction(operation);
}

module.exports = { inTransaction };
