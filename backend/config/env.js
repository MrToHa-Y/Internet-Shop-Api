import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import dotenv from "dotenv"

// Тесты получают переменные из .env.test (tests/setup/env.js) или из CI,
// поэтому локальный .env с адресом рабочей базы в них не подгружается.
if (process.env.NODE_ENV !== "test") {
  dotenv.config({ quiet: true })
}

const NODE_ENVS = ["development", "test", "production"]
const MIN_JWT_SECRET_LENGTH = 32

const packageInfo = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8")
)

function read(name) {
  const value = process.env[name]?.trim()

  return value === "" ? undefined : value
}

function requiredEnv(name) {
  const value = read(name)

  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`)
  }

  return value
}

function integerEnv(name, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = read(name)

  if (raw === undefined) {
    return fallback
  }

  const value = Number(raw)

  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer in range ${min}..${max}`)
  }

  return value
}

function readNodeEnv() {
  const value = read("NODE_ENV") ?? "development"

  if (!NODE_ENVS.includes(value)) {
    throw new Error(`NODE_ENV must be one of: ${NODE_ENVS.join(", ")}`)
  }

  return value
}

function readOrigins() {
  const raw = read("CORS_ORIGIN")

  if (raw === undefined) {
    return []
  }

  return raw.split(",").map((item) => {
    const value = item.trim()
    let origin

    try {
      origin = new URL(value).origin
    } catch {
      throw new Error(`CORS_ORIGIN contains invalid URL: ${value}`)
    }

    if (origin !== value) {
      throw new Error(`CORS_ORIGIN must list origins without path or trailing slash, for example ${origin}`)
    }

    return origin
  })
}

// Значение передаётся в app.set("trust proxy"): число доверенных прокси,
// "loopback" для Nginx на том же сервере или список адресов.
function readTrustProxy() {
  const raw = read("TRUST_PROXY")

  if (raw === undefined || raw === "false") {
    return false
  }

  if (/^\d+$/.test(raw)) {
    return Number(raw)
  }

  if (raw === "true") {
    throw new Error("TRUST_PROXY=true trusts any client; set the number of proxies or 'loopback'")
  }

  return raw
}

function readJwtSecret() {
  const secret = requiredEnv("JWT_SECRET")

  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`)
  }

  return secret
}

const nodeEnv = readNodeEnv()

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === "production",
  isTest: nodeEnv === "test",
  host: read("HOST") ?? "0.0.0.0",
  port: integerEnv("PORT", 3000, { min: 1, max: 65535 }),
  databaseUrl: requiredEnv("DATABASE_URL"),
  jwt: Object.freeze({
    secret: readJwtSecret(),
    expiresIn: read("JWT_EXPIRES_IN") ?? "15m",
    issuer: read("JWT_ISSUER") ?? "express-shop",
    audience: read("JWT_AUDIENCE") ?? "express-shop-api",
  }),
  corsOrigins: readOrigins(),
  trustProxy: readTrustProxy(),
  logLevel: read("LOG_LEVEL") ?? (nodeEnv === "test" ? "silent" : "info"),
  uploadDir: read("UPLOAD_DIR") ?? fileURLToPath(new URL("../../storage/product-images", import.meta.url)),
  rateLimits: Object.freeze({
    api: integerEnv("API_RATE_LIMIT", 300),
    login: integerEnv("LOGIN_RATE_LIMIT", 10),
    register: integerEnv("REGISTER_RATE_LIMIT", 5),
  }),
  app: Object.freeze({
    name: packageInfo.name,
    version: packageInfo.version,
    release: read("APP_VERSION") ?? read("RENDER_GIT_COMMIT")?.slice(0, 7) ?? "dev",
  }),
})
