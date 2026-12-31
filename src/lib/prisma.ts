import { PrismaClient } from "@prisma/client";

// Next dev reloads modules on every edit; without the global the SQLite file
// collects a new connection pool each time until it refuses to open.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
