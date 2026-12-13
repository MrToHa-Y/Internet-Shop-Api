import { PrismaPg } from "@prisma/adapter-pg"

import { PrismaClient } from "../../generated/prisma/client.ts"

export function createPrismaClient(connectionString) {
  const adapter = new PrismaPg({
    connectionString,
    // Адаптер отбрасывает смещение часового пояса из ответа PostgreSQL,
    // поэтому даты должны приходить сразу в UTC.
    options: "-c TimeZone=UTC",
  })

  return new PrismaClient({ adapter })
}
