import { rateLimit } from "express-rate-limit"

import { env } from "../config/env.js"

const FIFTEEN_MINUTES = 15 * 60 * 1000
const ONE_HOUR = 60 * 60 * 1000

function createLimiter({ windowMs, limit, message, ...options }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: message },
    ...options,
  })
}

export const apiLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: env.rateLimits.api,
  message: "Too many requests, please try again later",
})

// Удачные входы не расходуют лимит: ограничиваем только подбор пароля.
export const loginLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: env.rateLimits.login,
  skipSuccessfulRequests: true,
  message: "Too many login attempts, please try again later",
})

export const registerLimiter = createLimiter({
  windowMs: ONE_HOUR,
  limit: env.rateLimits.register,
  message: "Too many registrations from this address, please try again later",
})
