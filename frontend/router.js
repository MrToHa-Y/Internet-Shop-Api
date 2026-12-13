import { isAdmin, isAuthenticated } from "./session.js"
import * as admin from "./pages/admin.js"
import * as auth from "./pages/auth.js"
import * as cart from "./pages/cart.js"
import * as catalog from "./pages/catalog.js"
import * as orders from "./pages/orders.js"
import * as product from "./pages/product.js"
import * as profile from "./pages/profile.js"

const ROUTES = [
  { path: /^#\/$/, render: catalog.render },
  { path: /^#\/products\/(\d+)$/, render: product.render },
  { path: /^#\/cart$/, render: cart.render },
  { path: /^#\/login$/, render: auth.renderLogin, guestOnly: true },
  { path: /^#\/register$/, render: auth.renderRegister, guestOnly: true },
  { path: /^#\/orders$/, render: orders.render, requiresAuth: true },
  { path: /^#\/profile$/, render: profile.render, requiresAuth: true },
  { path: /^#\/admin$/, render: admin.render, requiresAdmin: true },
]

const LOGIN_REQUIRED = "Войдите, чтобы открыть эту страницу."

// Сообщение и адрес возврата живут до следующего показа страницы входа.
let pending = { message: "", returnTo: null, flash: "" }

export function navigate(hash) {
  if (location.hash === hash) {
    renderCurrentRoute()
  } else {
    location.hash = hash
  }
}

export function goToLogin(message = LOGIN_REQUIRED, returnTo = location.hash) {
  pending = { ...pending, message, returnTo: returnTo === "#/login" ? null : returnTo }
  navigate("#/login")
}

export function takeLoginContext() {
  const context = { message: pending.message, returnTo: pending.returnTo }

  pending = { ...pending, message: "", returnTo: null }

  return context
}

// Короткое сообщение для следующей страницы, например после оформления заказа.
export function flash(message) {
  pending.flash = message
}

export function takeFlash() {
  const message = pending.flash

  pending.flash = ""

  return message
}

function renderForbidden(root) {
  root.innerHTML = `
    <section class="panel">
      <h1>403</h1>
      <p class="lead">Недостаточно прав для этой страницы.</p>
    </section>
  `
}

function renderNotFound(root) {
  root.innerHTML = `
    <section class="panel">
      <h1>404</h1>
      <p class="lead">Страница не найдена. <a href="#/">Вернуться в каталог</a></p>
    </section>
  `
}

export function renderCurrentRoute() {
  const root = document.querySelector("#app")
  const hash = location.hash || "#/"

  for (const route of ROUTES) {
    const match = hash.match(route.path)

    if (!match) continue

    if (route.guestOnly && isAuthenticated()) {
      return navigate("#/")
    }

    if ((route.requiresAuth || route.requiresAdmin) && !isAuthenticated()) {
      return goToLogin(LOGIN_REQUIRED, hash)
    }

    if (route.requiresAdmin && !isAdmin()) {
      return renderForbidden(root)
    }

    return route.render(root, match.slice(1))
  }

  renderNotFound(root)
}
