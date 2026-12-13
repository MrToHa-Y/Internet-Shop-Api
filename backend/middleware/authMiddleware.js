import { AppError } from "../errors/AppError.js"
import { tokenService } from "../services/index.js"

function getBearerToken(req) {
  const header = req.headers.authorization

  if (!header) {
    return null
  }

  const [scheme, token, ...rest] = header.trim().split(/\s+/)

  if (scheme.toLowerCase() !== "bearer" || !token || rest.length > 0) {
    return null
  }

  return token
}

export function requireAuth(req, res, next) {
  const token = getBearerToken(req)

  if (!token) {
    return next(new AppError("Authentication required", 401))
  }

  try {
    const payload = tokenService.verify(token)

    req.user = {
      id: Number(payload.sub),
      role: payload.role,
    }
  } catch {
    return next(new AppError("Invalid or expired token", 401))
  }

  next()
}

export function requireRole(...allowedRoles) {
  return function (req, res, next) {
    if (!req.user) {
      return next(new AppError("Authentication required", 401))
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError("Forbidden", 403))
    }

    next()
  }
}

export const requireAdmin = [requireAuth, requireRole("admin")]
