import express from "express"

import { requireAuth, requireRole } from "../middleware/authMiddleware.js"
import { validateRequest, requireAnyField } from "../middleware/validationMiddleware.js"
import { receiveProductImage } from "../middleware/uploadMiddleware.js"
import {
  createProductValidation,
  updateProductValidation,
  productIdValidation,
  PRODUCT_FIELDS,
} from "../validators/productValidators.js"
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getProductSettings,
  demoPutProducts,
  demoPatchProducts,
  demoDeleteProducts,
} from "../controllers/productController.js"
import {
  uploadProductImageController,
  getProductImage,
  deleteProductImageController,
} from "../controllers/productImageController.js"

const router = express.Router()

router.use((req, res, next) => {
  console.log("Product Router:", req.method, req.originalUrl)
  next()
})

router.get("/", getProducts)

router.get(
  "/:id",
  productIdValidation,
  validateRequest,
  getProductById
)

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  createProductValidation,
  validateRequest,
  createProduct
)

router.put("/", demoPutProducts)
router.patch("/", demoPatchProducts)
router.delete("/", demoDeleteProducts)

router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  updateProductValidation,
  validateRequest,
  requireAnyField(PRODUCT_FIELDS),
  updateProduct
)

router.patch(
  "/:id/settings",
  productIdValidation,
  validateRequest,
  getProductSettings
)

router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  productIdValidation,
  validateRequest,
  deleteProduct
)

router.post(
  "/:id/image",
  requireAuth,
  requireRole("admin"),
  productIdValidation,
  validateRequest,
  receiveProductImage,
  uploadProductImageController
)

router.get(
  "/:id/image",
  productIdValidation,
  validateRequest,
  getProductImage
)

router.delete(
  "/:id/image",
  requireAuth,
  requireRole("admin"),
  productIdValidation,
  validateRequest,
  deleteProductImageController
)

export default router
