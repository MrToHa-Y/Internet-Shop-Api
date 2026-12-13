import express from "express"

import { requireAuth, requireRole } from "../middleware/authMiddleware.js"
import { validateRequest } from "../middleware/validationMiddleware.js"
import { idParamValidation } from "../validators/commonValidators.js"
import { createOrderValidation } from "../validators/orderValidators.js"
import {
  getOrders,
  getOrderById,
  getOrderItemsById,
  getMyOrders,
  getMyOrder,
  createOrderController,
} from "../controllers/orderController.js"

const router = express.Router()

router.get("/my", requireAuth, getMyOrders)

router.get(
  "/my/:id",
  requireAuth,
  idParamValidation,
  validateRequest,
  getMyOrder
)

router.post(
  "/",
  requireAuth,
  createOrderValidation,
  validateRequest,
  createOrderController
)

router.get("/", requireAuth, requireRole("admin"), getOrders)

router.get(
  "/:id",
  requireAuth,
  requireRole("admin"),
  idParamValidation,
  validateRequest,
  getOrderById
)

router.get(
  "/:id/items",
  requireAuth,
  requireRole("admin"),
  idParamValidation,
  validateRequest,
  getOrderItemsById
)

export default router
