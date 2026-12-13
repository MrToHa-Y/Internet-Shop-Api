import { afterAll, beforeAll, describe, expect, test } from "@jest/globals"

import { app, bearer, loginAs, request } from "../helpers/http.js"
import { ACCOUNTS, closeDatabase, prisma, resetDatabase } from "../helpers/testDb.js"

beforeAll(resetDatabase)
afterAll(closeDatabase)

describe("POST /api/auth/register", () => {
  test("creates user → 201 without password or hash in response", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "New Buyer",
      email: "New.Buyer@Test.Local",
      password: "BuyerPass123!",
    })

    expect(response.status).toBe(201)
    expect(response.body.user).toEqual({
      id: expect.any(Number),
      name: "New Buyer",
      email: "new.buyer@test.local",
      role: "user",
    })
    expect(JSON.stringify(response.body)).not.toMatch(/password|argon2/i)

    const stored = await prisma.user.findUnique({ where: { email: "new.buyer@test.local" } })

    expect(stored.passwordHash).toMatch(/^\$argon2id\$/)
  })

  test("already registered email → 409", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "Copy",
      email: ACCOUNTS.user.email,
      password: "Whatever123!",
    })

    expect(response.status).toBe(409)
  })

  test("invalid body → 400 with details", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "",
      email: "not-an-email",
      password: "short",
      role: "admin",
    })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe("Validation failed")
    expect(response.body.details.map((detail) => detail.msg)).toEqual(expect.arrayContaining([
      "email must be a valid email address",
      "Unknown field",
    ]))
  })
})

describe("POST /api/auth/login", () => {
  test("valid credentials → 200 with JWT", async () => {
    const response = await request(app).post("/api/auth/login").send({
      email: ACCOUNTS.admin.email,
      password: ACCOUNTS.admin.password,
    })

    expect(response.status).toBe(200)
    expect(response.body.accessToken.split(".")).toHaveLength(3)
    expect(response.body.user).toEqual(expect.objectContaining({ role: "admin" }))
    expect(response.body.user).not.toHaveProperty("passwordHash")
  })

  test("wrong password → 401", async () => {
    const response = await request(app).post("/api/auth/login").send({
      email: ACCOUNTS.user.email,
      password: "WrongPassword1!",
    })

    expect(response.status).toBe(401)
    expect(response.body.error).toBe("Invalid email or password")
  })
})

describe("GET /api/auth/me", () => {
  test("without token → 401", async () => {
    const response = await request(app).get("/api/auth/me")

    expect(response.status).toBe(401)
  })

  test("with forged token → 401", async () => {
    const response = await request(app).get("/api/auth/me").set(bearer("aaa.bbb.ccc"))

    expect(response.status).toBe(401)
    expect(response.body.error).toBe("Invalid or expired token")
  })

  test("with valid token → 200 and current user", async () => {
    const token = await loginAs("user")
    const response = await request(app).get("/api/auth/me").set(bearer(token))

    expect(response.status).toBe(200)
    expect(response.body.user.email).toBe(ACCOUNTS.user.email)
  })
})

describe("rate limiting", () => {
  test("repeated failed logins → 429", async () => {
    const statuses = []

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await request(app).post("/api/auth/login").send({
        email: ACCOUNTS.other.email,
        password: `Wrong-${attempt}`,
      })

      statuses.push(response.status)
    }

    expect(statuses).toContain(401)
    expect(statuses.at(-1)).toBe(429)
  })

  test("too many registrations from one address → 429", async () => {
    const statuses = []

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await request(app).post("/api/auth/register").send({
        name: "Bot",
        email: `bot${attempt}@test.local`,
        password: "BotPassword123!",
      })

      statuses.push(response.status)
    }

    expect(statuses.at(-1)).toBe(429)
  })
})
