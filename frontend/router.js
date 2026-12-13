import { API_URL } from "./config.js"
import { getAuthState } from "./authState.js"
import {
  renderHome,
  renderLogin,
  renderProfile,
  renderOrders,
  renderAdmin,
  renderForbidden,
  renderLoading,
  renderCors,
} from "./views.js"

const LOGIN_REQUIRED = "Войдите, чтобы открыть эту страницу."

let loginMessage = ""

export function navigate(hash, message = "") {
  loginMessage = message

  if (location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent("hashchange"))

    return
  }

  location.hash = hash
}

export function requireUser() {
  const auth = getAuthState()

  if (auth.status !== "authenticated") {
    navigate("#/login", LOGIN_REQUIRED)

    return false
  }

  return true
}

export function requireAdmin() {
  const auth = getAuthState()

  if (auth.status !== "authenticated") {
    navigate("#/login", LOGIN_REQUIRED)

    return false
  }

  if (auth.user.role !== "admin") {
    return false
  }

  return true
}

export function renderRoute() {
  const app = document.querySelector("#app")
  const route = location.hash || "#/"
  const auth = getAuthState()

  if (auth.status === "loading") {
    renderLoading(app)

    return "loading"
  }

  if (route === "#/login") {
    if (auth.status === "authenticated") {
      navigate("#/profile")

      return null
    }

    const message = loginMessage

    loginMessage = ""
    renderLogin(app, message)

    return "login"
  }

  if (route === "#/profile") {
    if (!requireUser()) return null

    renderProfile(app, auth.user)

    return "profile"
  }

  if (route === "#/orders") {
    if (!requireUser()) return null

    renderOrders(app)

    return "orders"
  }

  if (route === "#/admin") {
    if (!requireAdmin()) {
      if (getAuthState().status !== "authenticated") return null

      renderForbidden(app)

      return "forbidden"
    }

    renderAdmin(app)

    return "admin"
  }

  if (route === "#/cors") {
    renderCors(app, { frontendUrl: location.href, backendUrl: API_URL })

    return "cors"
  }

  renderHome(app)

  return "home"
}
