import { env } from "../config/env.js"
import { healthService } from "../services/index.js"

export function getLiveness(req, res) {
  res.json({
    status: "ok",
    version: env.app.version,
    release: env.app.release,
    uptime: Math.round(process.uptime()),
  })
}

export async function getReadiness(req, res) {
  const database = await healthService.checkDatabase()

  if (!database.ok) {
    req.log.warn({ err: database.error }, "Database is not ready")

    return res.status(503).json({ status: "not_ready", checks: { database: "down" } })
  }

  res.json({ status: "ready", checks: { database: "up" } })
}

export function getVersion(req, res) {
  res.json(env.app)
}
