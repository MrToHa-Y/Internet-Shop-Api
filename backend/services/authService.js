import { prisma } from "../config/prisma.js"
import { AppError } from "../errors/AppError.js"
import { hashPassword, verifyPassword } from "./passwordService.js"

const UNIQUE_ERROR = "P2002"

export const PUBLIC_USER_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
}

let dummyHashPromise = null

function getDummyHash() {
  dummyHashPromise ??= hashPassword("dummy-password-for-unknown-email")

  return dummyHashPromise
}

export function normalizeEmail(email) {
  return email.trim().toLowerCase()
}

export async function registerUser({ name, email, password }) {
  const normalizedEmail = normalizeEmail(email)

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  })

  if (existing) {
    throw new AppError("Email already registered", 409)
  }

  const passwordHash = await hashPassword(password)

  try {
    return await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
      },
      select: PUBLIC_USER_FIELDS,
    })
  } catch (error) {
    if (error.code === UNIQUE_ERROR) {
      throw new AppError("Email already registered", 409)
    }

    throw error
  }
}

export async function authenticateUser(email, password) {
  const user = await prisma.user.findUnique({
    where: { email: normalizeEmail(email) },
  })

  if (!user) {
    await verifyPassword(await getDummyHash(), password)

    return null
  }

  const valid = await verifyPassword(user.passwordHash, password)

  if (!valid) {
    return null
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  }
}

export async function getUserById(id) {
  return prisma.user.findUnique({
    where: { id },
    select: PUBLIC_USER_FIELDS,
  })
}
