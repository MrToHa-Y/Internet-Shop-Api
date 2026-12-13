import { authService } from "../services/index.js"

export async function register(req, res) {
  const { name, email, password } = req.validated
  const user = await authService.register({ name, email, password })

  res.status(201).json({ user })
}

export async function login(req, res) {
  const { email, password } = req.validated

  res.json(await authService.login({ email, password }))
}

export async function getCurrentUser(req, res) {
  res.json({ user: await authService.getProfile(req.user.id) })
}
