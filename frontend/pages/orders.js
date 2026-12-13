import { api } from "../api.js"
import { takeFlash } from "../router.js"
import { describeError, escapeHtml, formatDate, formatPrice, setStatus } from "../ui.js"

const STATUS_LABELS = {
  new: "новый",
  paid: "оплачен",
  shipped: "отправлен",
  done: "выполнен",
  cancelled: "отменён",
}

export function orderHtml(order, { showCustomer = false } = {}) {
  const lines = order.items.map((item) => `
    <li>${escapeHtml(item.product.name)} × ${item.quantity} — ${formatPrice(item.price * item.quantity)}</li>
  `).join("")

  return `
    <article class="order">
      <header class="order__header">
        <strong>Заказ #${order.id}</strong>
        <span>${formatDate(order.createdAt)}</span>
        <span class="badge">${escapeHtml(STATUS_LABELS[order.status] ?? order.status)}</span>
        ${showCustomer ? `<span>${escapeHtml(order.user.name)} · ${escapeHtml(order.user.email)}</span>` : ""}
      </header>
      <ul class="order__items">${lines}</ul>
      <p class="order__total">Итого: ${formatPrice(order.total)}</p>
    </article>
  `
}

export async function render(root) {
  root.innerHTML = `
    <section class="panel">
      <h1>Мои заказы</h1>
      <p id="orders-status" class="status" role="status"></p>
      <div id="orders" class="list"></div>
    </section>
  `

  const status = root.querySelector("#orders-status")
  const list = root.querySelector("#orders")
  const message = takeFlash()

  setStatus(status, message ? "success" : "loading", message || "Загрузка...")

  try {
    const orders = await api("/orders/my")

    list.innerHTML = orders.length > 0
      ? orders.map((order) => orderHtml(order)).join("")
      : '<p class="lead">Заказов пока нет. <a href="#/">Перейти в каталог</a></p>'

    if (!message) {
      setStatus(status, "success", `Заказов: ${orders.length}`)
    }
  } catch (error) {
    if (error.status !== 401) {
      setStatus(status, "error", describeError(error))
    }
  }
}
