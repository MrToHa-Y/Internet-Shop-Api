import express from "express"

import { getVersion } from "../controllers/healthController.js"

const router = express.Router()

router.get("/", (req, res) => {
  res.json({
    name: "Internet Shop API",
    resources: ["/api/products", "/api/categories", "/api/orders", "/api/auth", "/api/health"],
  })
})

router.get("/version", getVersion)

export default router
