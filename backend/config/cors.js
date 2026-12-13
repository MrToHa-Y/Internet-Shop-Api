import "dotenv/config"

function readFrontendOrigin() {
  const value = process.env.FRONTEND_ORIGIN?.trim()

  if (!value) {
    throw new Error("FRONTEND_ORIGIN is not set in .env")
  }

  let origin

  try {
    origin = new URL(value).origin
  } catch {
    throw new Error(`FRONTEND_ORIGIN is not a valid URL: ${value}`)
  }

  if (origin !== value) {
    throw new Error(`FRONTEND_ORIGIN must be an origin without path or trailing slash, for example ${origin}`)
  }

  return value
}

export const corsOptions = {
  origin: readFrontendOrigin(),
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}
