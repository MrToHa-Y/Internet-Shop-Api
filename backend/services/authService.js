import { AppError, PRISMA_ERRORS } from "../errors/AppError.js"

export const PUBLIC_USER_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
}

const INVALID_CREDENTIALS = "Invalid email or password"

export function normalizeEmail(email) {
  return email.trim().toLowerCase()
}

export function createAuthService({ db, passwords, tokens }) {
  let dummyHashPromise = null

  // Для неизвестного email всё равно проверяем пароль против фиктивного хеша,
  // чтобы время ответа не выдавало, зарегистрирован ли адрес.
  function getDummyHash() {
    dummyHashPromise ??= passwords.hash("dummy-password-for-unknown-email")

    return dummyHashPromise
  }

  return {
    async register({ name, email, password }) {
      const normalizedEmail = normalizeEmail(email)

      const existing = await db.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      })

      if (existing) {
        throw new AppError("Email already registered", 409)
      }

      const passwordHash = await passwords.hash(password)

      try {
        return await db.user.create({
          data: {
            name: name.trim(),
            email: normalizedEmail,
            passwordHash,
          },
          select: PUBLIC_USER_FIELDS,
        })
      } catch (error) {
        if (error.code === PRISMA_ERRORS.UNIQUE) {
          throw new AppError("Email already registered", 409)
        }

        throw error
      }
    },

    async login({ email, password }) {
      const user = await db.user.findUnique({
        where: { email: normalizeEmail(email) },
        select: { ...PUBLIC_USER_FIELDS, passwordHash: true },
      })

      if (!user) {
        await passwords.verify(await getDummyHash(), password)

        throw new AppError(INVALID_CREDENTIALS, 401)
      }

      if (!(await passwords.verify(user.passwordHash, password))) {
        throw new AppError(INVALID_CREDENTIALS, 401)
      }

      const { passwordHash, ...publicUser } = user

      return {
        user: publicUser,
        accessToken: tokens.create(publicUser),
      }
    },

    async getProfile(id) {
      const user = await db.user.findUnique({
        where: { id },
        select: PUBLIC_USER_FIELDS,
      })

      // Токен ещё действителен, но пользователя уже нет: сеанс недействителен.
      if (!user) {
        throw new AppError("User not found", 401)
      }

      return user
    },
  }
}
