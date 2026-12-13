import jwt from "jsonwebtoken"

import { jwtConfig } from "../config/jwt.js"

export function createAccessToken(user) {
  return jwt.sign(
    {
      role: user.role,
    },
    jwtConfig.secret,
    {
      algorithm: "HS256",
      subject: String(user.id),
      issuer: jwtConfig.issuer,
      audience: jwtConfig.audience,
      expiresIn: jwtConfig.expiresIn,
    }
  )
}

export function verifyAccessToken(token) {
  return jwt.verify(token, jwtConfig.secret, {
    algorithms: ["HS256"],
    issuer: jwtConfig.issuer,
    audience: jwtConfig.audience,
  })
}
