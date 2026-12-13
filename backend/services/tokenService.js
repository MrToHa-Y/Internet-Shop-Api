import jwt from "jsonwebtoken"

const ALGORITHM = "HS256"

export function createTokenService({ secret, expiresIn, issuer, audience }) {
  try {
    jwt.sign({}, secret, { expiresIn })
  } catch {
    throw new Error(`JWT_EXPIRES_IN has invalid format: ${expiresIn}`)
  }

  return {
    create(user) {
      return jwt.sign({ role: user.role }, secret, {
        algorithm: ALGORITHM,
        subject: String(user.id),
        issuer,
        audience,
        expiresIn,
      })
    },

    verify(token) {
      return jwt.verify(token, secret, {
        algorithms: [ALGORITHM],
        issuer,
        audience,
      })
    },
  }
}
