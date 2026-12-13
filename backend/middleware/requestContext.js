import { randomUUID } from "node:crypto"

import { logger } from "../config/logger.js"

const CLIENT_REQUEST_ID = /^[\w-]{8,100}$/

// Идентификатор от клиента принимаем только безопасного вида: он попадает в логи.
function resolveRequestId(req) {
  const fromClient = req.get("X-Request-Id")

  return fromClient && CLIENT_REQUEST_ID.test(fromClient) ? fromClient : randomUUID()
}

export function requestContext(req, res, next) {
  const requestId = resolveRequestId(req)
  const startedAt = process.hrtime.bigint()

  req.requestId = requestId
  req.log = logger.child({ requestId })
  res.set("X-Request-Id", requestId)

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6

    req.log.info({
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      userId: req.user?.id,
    }, "Request completed")
  })

  next()
}
