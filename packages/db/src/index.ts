import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { wedomPrisma?: PrismaClient };

export const prisma = globalForPrisma.wedomPrisma ?? new PrismaClient();

const nodeEnv = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV;
if (nodeEnv !== "production") globalForPrisma.wedomPrisma = prisma;

export * from "@prisma/client";
