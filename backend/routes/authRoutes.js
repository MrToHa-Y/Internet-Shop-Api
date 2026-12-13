import express from "express"

import { requireAuth } from "../middleware/authMiddleware.js"
import { loginLimiter } from "../middleware/rateLimiters.js"
import { validateRequest } from "../middleware/validationMiddleware.js"
import { registerValidation, loginValidation } from "../validators/authValidators.js"
import {
  register,
  login,
  getCurrentUser,
} from "../controllers/authController.js"

const router = express.Router()

router.post(
  "/register",
  registerValidation,
  validateRequest,
  register
)

router.post(
  "/login",
  loginLimiter,
  loginValidation,
  validateRequest,
  login
)

router.get("/me", requireAuth, getCurrentUser)

export default router
