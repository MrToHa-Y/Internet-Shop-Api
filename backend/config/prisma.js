import "dotenv/config"

import { PrismaPg } from "@prisma/adapter-pg"

import { PrismaClient } from "../../generated/prisma/client"

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  // Адаптер отбрасывает смещение часового пояса из ответа PostgreSQL,
  // поэтому даты должны приходить сразу в UTC.
  options: "-c TimeZone=UTC",
})

export const prisma = new PrismaClient({
  adapter,
})
