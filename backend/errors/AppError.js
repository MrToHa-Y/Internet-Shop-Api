export class AppError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    super(message)

    this.name = "AppError"
    this.statusCode = statusCode
    this.details = details
  }
}

// Коды ошибок Prisma, которые сервисы переводят в понятные HTTP-ответы.
export const PRISMA_ERRORS = Object.freeze({
  UNIQUE: "P2002",
  FOREIGN_KEY: "P2003",
  NOT_FOUND: "P2025",
})
