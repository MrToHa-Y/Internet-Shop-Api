import { fileURLToPath } from "node:url"

import cors from "cors"
import express from "express"
import helmet from "helmet"

import { corsOptions } from "./config/cors.js"
import { env } from "./config/env.js"
import { getVersion } from "./controllers/healthController.js"
import { errorHandler } from "./middleware/errorHandler.js"
import { notFound } from "./middleware/notFound.js"
import { apiLimiter } from "./middleware/rateLimiters.js"
import { requestContext } from "./middleware/requestContext.js"
import authRoutes from "./routes/authRoutes.js"
import categoryRoutes from "./routes/categoryRoutes.js"
import healthRoutes from "./routes/healthRoutes.js"
import infoRoutes from "./routes/infoRoutes.js"
import orderRoutes from "./routes/orderRoutes.js"
import productRoutes from "./routes/productRoutes.js"

const frontendDir = fileURLToPath(new URL("../frontend", import.meta.url))

export const app = express()

app.disable("x-powered-by")
app.set("trust proxy", env.trustProxy)

app.use(requestContext)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      // На VPS без домена сайт открывается по HTTP: принудительный переход
      // на HTTPS сломал бы загрузку скриптов и стилей.
      upgradeInsecureRequests: null,
    },
  },
}))
app.use(cors(corsOptions))

// Health checks вызываются платформой часто, поэтому они вне rate limit.
app.use("/health", healthRoutes)
app.use("/api/health", healthRoutes)

app.use("/api", apiLimiter)
app.use(express.json({ limit: "100kb" }))

app.use("/api", infoRoutes)
app.use("/api/auth", authRoutes)
app.use("/api/products", productRoutes)
app.use("/api/categories", categoryRoutes)
app.use("/api/orders", orderRoutes)
app.get("/version", getVersion)

app.use(express.static(frontendDir))

app.use(notFound)
app.use(errorHandler)
