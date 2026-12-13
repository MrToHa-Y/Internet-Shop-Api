import { api } from "../api.js"
import {
  clearCart,
  getCartItems,
  getCartTotal,
  refreshCart,
  removeFromCart,
  setQuantity,
} from "../cart.js"
import { flash, goToLogin, navigate } from "../router.js"
import { isAuthenticated } from "../session.js"
import { describeError, escapeHtml, formatPrice, setStatus } from "../ui.js"

function itemRow(item) {
  const unavailable = item.inStock === false

  return `
    <tr class="${unavailable ? "is-unavailable" : ""}">
      <td><a href="#/products/${item.productId}">${escapeHtml(item.name)}</a>${unavailable ? '<br><span class="badge badge--off">нет в наличии</span>' : ""}</td>
      <td>${formatPrice(item.price)}</td>
      <td><input class="qty" type="number" min="1" max="100" step="1" value="${item.quantity}" data-qty="${item.productId}" aria-label="Количество"></td>
      <td>${formatPrice(item.price * item.quantity)}</td>
      <td><button type="button" class="small" data-remove="${item.productId}">Удалить</button></td>
    </tr>
  `
}

function renderItems(root) {
  const items = getCartItems()
  const content = root.querySelector("#cart-content")

  if (items.length === 0) {
    content.innerHTML = '<p class="lead">Корзина пуста. <a href="#/">Перейти в каталог</a></p>'

    return
  }

  content.innerHTML = `
    <table class="table">
      <thead>
        <tr><th>Товар</th><th>Цена</th><th>Кол-во</th><th>Сумма</th><th></th></tr>
      </thead>
      <tbody>${items.map(itemRow).join("")}</tbody>
    </table>

    <p class="total">Итого: <strong>${formatPrice(getCartTotal())}</strong></p>
    <p class="lead">Окончательную сумму рассчитывает сервер по текущим ценам.</p>

    <div class="actions">
      <button id="checkout" type="button">Оформить заказ</button>
      <button id="clear-cart" type="button" class="secondary">Очистить корзину</button>
    </div>
  `
}

async function checkout(root) {
  const status = root.querySelector("#cart-status")
  const button = root.querySelector("#checkout")

  if (!isAuthenticated()) {
    return goToLogin("Войдите, чтобы оформить заказ.", "#/cart")
  }

  button.disabled = true
  setStatus(status, "loading", "Оформляем заказ...")

  try {
    const order = await api("/orders", {
      method: "POST",
      body: {
        items: getCartItems().map(({ productId, quantity }) => ({ productId, quantity })),
      },
    })

    clearCart()
    flash(`Заказ #${order.id} оформлен на сумму ${formatPrice(order.total)}.`)
    navigate("#/orders")
  } catch (error) {
    if (error.status === 401) return

    setStatus(status, "error", describeError(error))
    button.disabled = false
  }
}

async function syncWithCatalog(root) {
  if (getCartItems().length === 0) return

  try {
    refreshCart(await api("/products"))
    renderItems(root)
  } catch {
    // Без актуального каталога показываем сохранённые данные; сервер всё проверит при заказе.
  }
}

export function render(root) {
  root.innerHTML = `
    <section id="cart-page" class="panel">
      <h1>Корзина</h1>
      <div id="cart-content"></div>
      <p id="cart-status" class="status" role="status"></p>
    </section>
  `

  const page = root.querySelector("#cart-page")

  renderItems(page)
  syncWithCatalog(page)

  page.addEventListener("change", (event) => {
    const input = event.target.closest("[data-qty]")

    if (!input) return

    setQuantity(Number(input.dataset.qty), Number(input.value))
    renderItems(page)
  })

  page.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]")

    if (remove) {
      removeFromCart(Number(remove.dataset.remove))
      renderItems(page)
    }

    if (event.target.id === "clear-cart") {
      clearCart()
      renderItems(page)
    }

    if (event.target.id === "checkout") {
      checkout(page)
    }
  })
}
