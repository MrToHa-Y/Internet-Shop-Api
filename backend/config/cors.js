import { env } from "./env.js"

// Клиентское приложение раздаётся самим API (тот же origin), поэтому CORS
// нужен только сторонним клиентам из списка CORS_ORIGIN. Пустой список
// означает, что браузер не допустит чтение ответа с чужого origin.
export const corsOptions = {
  origin: env.corsOrigins.length > 0 ? env.corsOrigins : false,
  methods: ["GET", "POST", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
  exposedHeaders: ["X-Request-Id"],
  maxAge: 600,
}
