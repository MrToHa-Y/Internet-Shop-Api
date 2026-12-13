import { afterAll, describe, expect, test } from "@jest/globals"

import { app, request } from "../helpers/http.js"
import { closeDatabase } from "../helpers/testDb.js"

afterAll(closeDatabase)

describe("health checks", () => {
  test("GET /api/health → 200 with version", async () => {
    const response = await request(app).get("/api/health")

    expect(response.status).toBe(200)
    expect(response.headers["content-type"]).toMatch(/json/)
    expect(response.body).toEqual(expect.objectContaining({
      status: "ok",
      version: expect.any(String),
    }))
  })

  test("GET /health/ready → 200 when PostgreSQL is reachable", async () => {
    const response = await request(app).get("/health/ready")

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: "ready", checks: { database: "up" } })
  })

  test("health response does not leak configuration", async () => {
    const response = await request(app).get("/api/health/live")

    expect(JSON.stringify(response.body)).not.toMatch(/postgres|secret/i)
  })
})

describe("cross-cutting behaviour", () => {
  test("unknown route → 404 with requestId matching response header", async () => {
    const response = await request(app).get("/api/unknown")

    expect(response.status).toBe(404)
    expect(response.body.requestId).toBe(response.headers["x-request-id"])
  })

  test("keeps safe X-Request-Id sent by client", async () => {
    const response = await request(app).get("/api/health").set("X-Request-Id", "smoke-test-0001")

    expect(response.headers["x-request-id"]).toBe("smoke-test-0001")
  })

  test("Helmet sets security headers and hides Express", async () => {
    const response = await request(app).get("/api/health")

    expect(response.headers["x-content-type-options"]).toBe("nosniff")
    expect(response.headers["content-security-policy"]).toContain("default-src 'self'")
    expect(response.headers["x-powered-by"]).toBeUndefined()
  })

  test("CORS allows only configured origin", async () => {
    const allowed = await request(app).get("/api/products").set("Origin", "http://allowed.example")
    const foreign = await request(app).get("/api/products").set("Origin", "http://evil.example")

    expect(allowed.headers["access-control-allow-origin"]).toBe("http://allowed.example")
    expect(foreign.headers["access-control-allow-origin"]).toBeUndefined()
  })

  test("malformed JSON body → 400", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{not json")

    expect(response.status).toBe(400)
    expect(response.body.error).toBe("Invalid JSON in request body")
  })

  test("serves client application at /", async () => {
    const response = await request(app).get("/")

    expect(response.status).toBe(200)
    expect(response.headers["content-type"]).toMatch(/html/)
  })
})
