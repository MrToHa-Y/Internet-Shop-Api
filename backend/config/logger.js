import pino from "pino"

import { env } from "./env.js"

export const logger = pino({
  level: env.logLevel,
  base: {
    service: env.app.name,
    release: env.app.release,
  },
  redact: {
    paths: [
      "password",
      "passwordHash",
      "accessToken",
      "*.password",
      "*.passwordHash",
      "*.accessToken",
      "req.headers.authorization",
      "headers.authorization",
    ],
    censor: "[REDACTED]",
  },
})
