import { describe, expect, test } from "@jest/globals"

import { createTokenService } from "../../backend/services/tokenService.js"

const settings = {
  secret: "unit-test-secret-0123456789abcdef0123456789",
  expiresIn: "15m",
  issuer: "express-shop",
  audience: "express-shop-api",
}

describe("tokenService", () => {
  test("creates token that verifies back to user id and role", () => {
    const tokens = createTokenService(settings)

    const payload = tokens.verify(tokens.create({ id: 42, role: "admin" }))

    expect(payload).toMatchObject({
      sub: "42",
      role: "admin",
      iss: "express-shop",
      aud: "express-shop-api",
    })
  })

  test("rejects token issued for another audience", () => {
    const foreign = createTokenService({ ...settings, audience: "other-api" })
    const tokens = createTokenService(settings)

    expect(() => tokens.verify(foreign.create({ id: 1, role: "user" }))).toThrow(/audience/)
  })

  test("rejects token signed with another secret", () => {
    const forged = createTokenService({ ...settings, secret: "another-secret-0123456789abcdef012345678" })
    const tokens = createTokenService(settings)

    expect(() => tokens.verify(forged.create({ id: 1, role: "admin" }))).toThrow(/signature/)
  })

  test("fails fast on invalid expiresIn setting", () => {
    expect(() => createTokenService({ ...settings, expiresIn: "soon" })).toThrow(/JWT_EXPIRES_IN/)
  })
})
