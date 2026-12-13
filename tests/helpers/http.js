import request from "supertest"

import { app } from "../../backend/app.js"
import { ACCOUNTS } from "./testDb.js"

// Токен получаем настоящим входом: так проверяется весь auth flow.
export async function loginAs(role) {
  const { email, password } = ACCOUNTS[role]
  const response = await request(app).post("/api/auth/login").send({ email, password })

  if (response.status !== 200) {
    throw new Error(`Login as ${role} failed with ${response.status}`)
  }

  return response.body.accessToken
}

export function bearer(token) {
  return { Authorization: `Bearer ${token}` }
}

// Минимальный корректный PNG 1×1.
export const PNG_IMAGE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
)

export { app, request }
