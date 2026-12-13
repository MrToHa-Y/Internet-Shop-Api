import express from "express"

import { requireAuth, requireRole } from "../middleware/authMiddleware.js"
import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../controllers/categoryController.js"

const router = express.Router()

router.get("/", getCategories)
router.get("/:id", getCategoryById)
router.post("/", requireAuth, requireRole("admin"), createCategory)
router.patch("/:id", requireAuth, requireRole("admin"), updateCategory)
router.delete("/:id", requireAuth, requireRole("admin"), deleteCategory)

export default router
