import { api, onUnauthorized } from "./api.js"
import { getCartCount, onCartChange } from "./cart.js"
import { goToLogin, navigate, renderCurrentRoute } from "./router.js"
import { endSession, getUser, isAuthenticated, onSessionChange, updateUser } from "./session.js"
import { emptyImage, escapeHtml } from "./ui.js"

const LINKS = [
  { hash: "#/", label: "Каталог" },
  { hash: "#/cart", label: "Корзина", cart: true },
  { hash: "#/orders", label: "Мои заказы", auth: true },
  { hash: "#/profile", label: "Профиль", auth: true },
  { hash: "#/admin", label: "Управление", admin: true },
  { hash: "#/login", label: "Вход", guest: true },
  { hash: "#/register", label: "Регистрация", guest: true },
]

function isVisible(link, user) {
  if (link.guest) return !user
  if (link.auth) return Boolean(user)
  if (link.admin) return user?.role === "admin"

  return true
}

function renderNavigation() {
  const nav = document.querySelector("#navigation")
  const user = getUser()
  const current = location.hash || "#/"
  const count = getCartCount()

  const links = LINKS.filter((link) => isVisible(link, user)).map((link) => {
    const label = link.cart && count > 0 ? `${link.label} <span class="counter">${count}</span>` : link.label
    const active = current === link.hash ? ' aria-current="page"' : ""

    return `<a href="${link.hash}"${active}>${label}</a>`
  })

  if (user) {
    links.push(`<span class="nav__user">${escapeHtml(user.name)}</span>`)
    links.push('<button id="logout-button" type="button" class="secondary">Выйти</button>')
  }

  nav.innerHTML = links.join("")
}

// Проверяем сохранённый токен: роль могла измениться, а токен — истечь.
async function restoreSession() {
  if (!isAuthenticated()) return

  try {
    const { user } = await api("/auth/me")

    updateUser(user)
  } catch {
    // При 401 api() уже завершил сеанс; при недоступности сервера оставляем сохранённый.
  }
}

document.querySelector("#navigation").addEventListener("click", (event) => {
  if (event.target.id !== "logout-button") return

  endSession()
  navigate("#/")
})

// Файл изображения может пропасть (временный диск Render) — показываем заглушку.
// Событие error не всплывает, поэтому слушаем на фазе перехвата; inline onerror запрещён CSP.
document.addEventListener("error", (event) => {
  const image = event.target

  if (image instanceof HTMLImageElement && image.dataset.productImage !== undefined) {
    image.replaceWith(emptyImage(image.className))
  }
}, true)

onUnauthorized(() => goToLogin("Сессия истекла. Войдите снова."))
onSessionChange(renderNavigation)
onCartChange(renderNavigation)

window.addEventListener("hashchange", () => {
  renderNavigation()
  renderCurrentRoute()
})

renderNavigation()
renderCurrentRoute()
restoreSession()
