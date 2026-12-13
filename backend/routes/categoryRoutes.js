import express from "express"

import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../controllers/categoryController.js"
import { requireAdmin } from "../middleware/authMiddleware.js"
import { validateRequest } from "../middleware/validationMiddleware.js"
import { createCategoryValidation, updateCategoryValidation } from "../validators/categoryValidators.js"
import { idParamValidation } from "../validators/commonValidators.js"

const router = express.Router()

router.get("/", getCategories)
router.get("/:id", idParamValidation, validateRequest, getCategoryById)
router.post("/", requireAdmin, createCategoryValidation, validateRequest, createCategory)
router.patch("/:id", requireAdmin, updateCategoryValidation, validateRequest, updateCategory)
router.delete("/:id", requireAdmin, idParamValidation, validateRequest, deleteCategory)

export default router
