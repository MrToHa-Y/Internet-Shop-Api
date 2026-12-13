import {
  registerUser,
  authenticateUser,
  getUserById,
} from "../services/authService.js"
import { createAccessToken } from "../services/tokenService.js"

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.validated
    const user = await registerUser({ name, email, password })

    res.status(201).json({ user })
  } catch (error) {
    next(error)
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.validated
    const user = await authenticateUser(email, password)
    if (!user) {
      return res.status(401).json({
        error: "Invalid email or password",
      })
    }

    const accessToken = createAccessToken(user)

    res.json({
      user,
      accessToken,
    })
  } catch (error) {
    next(error)
  }
}

export async function getCurrentUser(req, res, next) {
  try {
    const user = await getUserById(req.user.id)

    if (!user) {
      return res.status(401).json({
        error: "User not found",
      })
    }

    res.json({ user })
  } catch (error) {
    next(error)
  }
}
