import express from "express"

const router = express.Router()

const shop = {
  name: "Tech Store",
  description: "Учебный интернет-магазин компьютерной техники",
  currency: "KZT",
}

router.get("/", (req, res) => {
  res.send("Internet Shop API")
})

router.get("/about", (req, res) => {
  res.send("Учебный REST API интернет-магазина компьютерной техники.")
})

router.get("/api", (req, res) => {
  res.json({
    name: "Internet Shop API",
    version: "1.0",
    resources: ["/api/products", "/api/categories", "/api/orders", "/api/auth"],
  })
})

router.get("/api/status", (req, res) => {
  res.json({
    status: "ok",
    requestTime: req.requestTime,
  })
})

router.get("/api/shop", (req, res) => {
  res.json(shop)
})

export default router
