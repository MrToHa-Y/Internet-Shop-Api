import express from "express"

import {
  getOrders,
  getOrderById,
  getOrderItems,
  getMyOrders,
  getMyOrder,
  createOrder,
} from "../controllers/orderController.js"
import { requireAdmin, requireAuth } from "../middleware/authMiddleware.js"
import { validateRequest } from "../middleware/validationMiddleware.js"
import { idParamValidation } from "../validators/commonValidators.js"
import { createOrderValidation, orderListValidation } from "../validators/orderValidators.js"

const router = express.Router()

router.get("/my", requireAuth, getMyOrders)
router.get("/my/:id", requireAuth, idParamValidation, validateRequest, getMyOrder)
router.post("/", requireAuth, createOrderValidation, validateRequest, createOrder)

router.get("/", requireAdmin, orderListValidation, validateRequest, getOrders)
router.get("/:id", requireAdmin, idParamValidation, validateRequest, getOrderById)
router.get("/:id/items", requireAdmin, idParamValidation, validateRequest, getOrderItems)

export default router
