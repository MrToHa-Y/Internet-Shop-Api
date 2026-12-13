import express from "express"

import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../controllers/productController.js"
import {
  uploadProductImage,
  getProductImage,
  deleteProductImage,
} from "../controllers/productImageController.js"
import { requireAdmin } from "../middleware/authMiddleware.js"
import { receiveProductImage } from "../middleware/uploadMiddleware.js"
import { validateRequest, requireAnyField } from "../middleware/validationMiddleware.js"
import {
  createProductValidation,
  updateProductValidation,
  productIdValidation,
  productListValidation,
  PRODUCT_FIELDS,
} from "../validators/productValidators.js"

const router = express.Router()

router.get("/", productListValidation, validateRequest, getProducts)
router.get("/:id", productIdValidation, validateRequest, getProductById)
router.post("/", requireAdmin, createProductValidation, validateRequest, createProduct)

router.patch(
  "/:id",
  requireAdmin,
  updateProductValidation,
  validateRequest,
  requireAnyField(PRODUCT_FIELDS),
  updateProduct
)

router.delete("/:id", requireAdmin, productIdValidation, validateRequest, deleteProduct)

// Файл принимаем только после проверки прав и id, чтобы не писать на диск лишнего.
router.post(
  "/:id/image",
  requireAdmin,
  productIdValidation,
  validateRequest,
  receiveProductImage,
  uploadProductImage
)

router.get("/:id/image", productIdValidation, validateRequest, getProductImage)
router.delete("/:id/image", requireAdmin, productIdValidation, validateRequest, deleteProductImage)

export default router
