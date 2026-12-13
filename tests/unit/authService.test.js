import { beforeEach, describe, expect, jest, test } from "@jest/globals"

import { createAuthService, normalizeEmail } from "../../backend/services/authService.js"
import { prismaError } from "../helpers/prismaError.js"

const storedUser = {
  id: 7,
  name: "Anna",
  email: "anna@example.com",
  role: "user",
  passwordHash: "$argon2id$stored-hash",
}

describe("authService", () => {
  let db
  let passwords
  let tokens
  let service

  beforeEach(() => {
    db = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    }
    passwords = {
      hash: jest.fn().mockResolvedValue("$argon2id$new-hash"),
      verify: jest.fn(),
    }
    tokens = { create: jest.fn().mockReturnValue("signed.jwt.token") }
    service = createAuthService({ db, passwords, tokens })
  })

  describe("register", () => {
    test("stores normalized email and password hash, never the password", async () => {
      db.user.findUnique.mockResolvedValue(null)
      db.user.create.mockResolvedValue({ id: 8, name: "Anna", email: "anna@example.com", role: "user" })

      const user = await service.register({ name: " Anna ", email: " Anna@Example.COM ", password: "Secret123!" })

      expect(passwords.hash).toHaveBeenCalledWith("Secret123!")
      expect(db.user.create).toHaveBeenCalledWith(expect.objectContaining({
        data: { name: "Anna", email: "anna@example.com", passwordHash: "$argon2id$new-hash" },
      }))
      expect(user).not.toHaveProperty("passwordHash")
    })

    test("rejects already registered email with 409 without hashing", async () => {
      db.user.findUnique.mockResolvedValue({ id: 7 })

      await expect(service.register({ name: "Anna", email: "anna@example.com", password: "Secret123!" }))
        .rejects.toMatchObject({ message: "Email already registered", statusCode: 409 })
      expect(passwords.hash).not.toHaveBeenCalled()
    })

    test("maps unique violation from a concurrent registration to 409", async () => {
      db.user.findUnique.mockResolvedValue(null)
      db.user.create.mockRejectedValue(prismaError("P2002"))

      await expect(service.register({ name: "Anna", email: "anna@example.com", password: "Secret123!" }))
        .rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe("login", () => {
    test("returns public user and access token for valid credentials", async () => {
      db.user.findUnique.mockResolvedValue(storedUser)
      passwords.verify.mockResolvedValue(true)

      const result = await service.login({ email: "ANNA@example.com", password: "Secret123!" })

      expect(passwords.verify).toHaveBeenCalledWith(storedUser.passwordHash, "Secret123!")
      expect(result).toEqual({
        user: { id: 7, name: "Anna", email: "anna@example.com", role: "user" },
        accessToken: "signed.jwt.token",
      })
      expect(tokens.create).toHaveBeenCalledWith(result.user)
    })

    test("rejects wrong password with 401", async () => {
      db.user.findUnique.mockResolvedValue(storedUser)
      passwords.verify.mockResolvedValue(false)

      await expect(service.login({ email: "anna@example.com", password: "wrong" }))
        .rejects.toMatchObject({ message: "Invalid email or password", statusCode: 401 })
      expect(tokens.create).not.toHaveBeenCalled()
    })

    test("still verifies a dummy hash for unknown email", async () => {
      db.user.findUnique.mockResolvedValue(null)
      passwords.verify.mockResolvedValue(false)

      await expect(service.login({ email: "ghost@example.com", password: "whatever" }))
        .rejects.toMatchObject({ statusCode: 401 })
      expect(passwords.verify).toHaveBeenCalledTimes(1)
      expect(passwords.verify).toHaveBeenCalledWith("$argon2id$new-hash", "whatever")
    })
  })

  describe("getProfile", () => {
    test("treats deleted user as invalid session (401)", async () => {
      db.user.findUnique.mockResolvedValue(null)

      await expect(service.getProfile(7)).rejects.toMatchObject({ statusCode: 401 })
    })
  })
})

describe("normalizeEmail", () => {
  test("trims and lowercases email", () => {
    expect(normalizeEmail("  User@Mail.KZ ")).toBe("user@mail.kz")
  })
})
