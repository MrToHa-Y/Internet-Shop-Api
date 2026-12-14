import { app } from "./app.js"
import { env } from "./config/env.js"
import { logger } from "./config/logger.js"
import { prisma } from "./config/prisma.js"

const SHUTDOWN_TIMEOUT_MS = 10_000

logger.info({
  nodeEnv: env.nodeEnv,
  nodeVersion: process.version,
  port: env.port,
  databaseConfigured: Boolean(env.databaseUrl),
  corsOrigins: env.corsOrigins,
  trustProxy: env.trustProxy,
}, "Application starting")

const server = app.listen(env.port, env.host, () => {
  // 0.0.0.0 — "все сетевые интерфейсы"; в браузере открывается через localhost.
  const browserHost = ["0.0.0.0", "::"].includes(env.host) ? "localhost" : env.host
  const url = `http://${browserHost}:${env.port}`

  logger.info({ host: env.host, port: env.port, url }, `HTTP server started: ${url}`)
})

server.on("error", (error) => {
  logger.fatal({ err: error }, "HTTP server failed to start")
  process.exit(1)
})

let shuttingDown = false

function shutdown(signal) {
  if (shuttingDown) return

  shuttingDown = true
  logger.info({ signal }, "Shutdown started")

  const forceTimer = setTimeout(() => {
    logger.fatal("Graceful shutdown timeout")
    server.closeAllConnections()
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)

  forceTimer.unref()

  // close() перестаёт принимать соединения и ждёт завершения активных запросов.
  server.close(async (error) => {
    if (error) {
      logger.error({ err: error }, "HTTP server close failed")
      process.exitCode = 1
    }

    await prisma.$disconnect()
    logger.info("Shutdown completed")
  })

  server.closeIdleConnections()
}

process.once("SIGTERM", () => shutdown("SIGTERM"))
process.once("SIGINT", () => shutdown("SIGINT"))

// После непойманной ошибки состояние процесса неизвестно: завершаемся,
// а systemd или Render перезапустят сервис.
process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "Uncaught exception")
  process.exit(1)
})

process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "Unhandled promise rejection")
  process.exit(1)
})
