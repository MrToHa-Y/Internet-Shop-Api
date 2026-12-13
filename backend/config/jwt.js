import "dotenv/config"

import jwt from "jsonwebtoken"

const MIN_SECRET_LENGTH = 64

function readSetting(name) {
  const value = process.env[name]?.trim()

  if (!value) {
    throw new Error(`${name} is not set in .env`)
  }

  return value
}

const secret = readSetting("JWT_SECRET")

if (secret.length < MIN_SECRET_LENGTH) {
  throw new Error(
    `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters (32 random bytes in hex)`
  )
}

export const jwtConfig = {
  secret,
  expiresIn: readSetting("JWT_EXPIRES_IN"),
  issuer: readSetting("JWT_ISSUER"),
  audience: readSetting("JWT_AUDIENCE"),
}

try {
  jwt.sign({}, jwtConfig.secret, { expiresIn: jwtConfig.expiresIn })
} catch {
  throw new Error(`JWT_EXPIRES_IN has invalid format: ${jwtConfig.expiresIn}`)
}
