import multer from "multer"

import { logger } from "../config/logger.js"

const ONLY_ONE_IMAGE = 'Only one file in field "image" is allowed'

const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE: [413, "Image is too large"],
  LIMIT_FILE_COUNT: [400, ONLY_ONE_IMAGE],
  LIMIT_UNEXPECTED_FILE: [400, ONLY_ONE_IMAGE],
}

const BODY_ERRORS = {
  "entity.too.large": [413, "Request body too large"],
  "entity.parse.failed": [400, "Invalid JSON in request body"],
}

function describe(error) {
  if (error instanceof multer.MulterError) {
    return UPLOAD_ERRORS[error.code] ?? [400, "Upload failed"]
  }

  if (BODY_ERRORS[error.type]) {
    return BODY_ERRORS[error.type]
  }

  const status = error.statusCode ?? error.status ?? 500

  return [status, status < 500 ? error.message : "Internal server error"]
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  const [status, message] = describe(error)
  const log = req.log ?? logger
  const context = { method: req.method, path: req.originalUrl, statusCode: status }

  // Полная ошибка со стеком нужна только для 5xx; клиент её не получает.
  if (status >= 500) {
    log.error({ ...context, err: error }, "Request failed")
  } else {
    log.warn({ ...context, reason: message }, "Request rejected")
  }

  res.status(status).json({
    error: message,
    ...(status < 500 && error.details ? { details: error.details } : {}),
    requestId: req.requestId,
  })
}
