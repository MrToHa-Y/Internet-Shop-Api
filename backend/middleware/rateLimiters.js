import "dotenv/config"

import { rateLimit } from "express-rate-limit"

const WINDOW_MS = 15 * 60 * 1000

function readLimit(name, fallback) {
  const raw = process.env[name]?.trim()

  if (!raw) {
    return fallback
  }

  const value = Number(raw)

  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`)
  }

  return value
}

export const apiLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: readLimit("API_RATE_LIMIT", 300),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
})

export const loginLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: readLimit("LOGIN_RATE_LIMIT", 10),
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Too many login attempts, please try again later" },
})
