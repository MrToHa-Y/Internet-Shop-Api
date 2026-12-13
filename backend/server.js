import express from "express"
import cors from "cors"
import helmet from "helmet"

import { corsOptions } from "./config/cors.js"
import logger from "./middleware/logger.js"
import requestTime from "./middleware/requestTime.js"
import { apiLimiter } from "./middleware/rateLimiters.js"
import { notFound } from "./middleware/notFound.js"
import { errorHandler } from "./middleware/errorHandler.js"
import infoRoutes from "./routes/infoRoutes.js"
import productRoutes from "./routes/productRoutes.js"
import categoryRoutes from "./routes/categoryRoutes.js"
import orderRoutes from "./routes/orderRoutes.js"
import authRoutes from "./routes/authRoutes.js"
import demoRoutes from "./routes/demoRoutes.js"

const app = express()
const PORT = process.env.PORT || 3000

app.use(logger)
app.use(requestTime)
app.use(helmet())
app.use(cors(corsOptions))
app.use("/api", apiLimiter)
app.use(express.json({
  limit: "100kb",
}))

app.use("/", infoRoutes)
app.use("/api/products", productRoutes)
app.use("/api/categories", categoryRoutes)
app.use("/api/orders", orderRoutes)
app.use("/api/auth", authRoutes)
app.use("/api/demo-cookie", demoRoutes)

app.use(notFound)

app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`Server: http://localhost:${PORT}`)
})
