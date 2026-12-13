import { apiFetch, APIError } from "./api.js"
import {
  getAuthState,
  onAuthChange,
  setLoading,
  setAuthenticated,
  setGuest,
} from "./authState.js"
import { renderRoute, navigate } from "./router.js"
import { setStatus, createRow, createActionButton, createProductThumb } from "./views.js"
import {
  testProducts,
  testCreateProduct,
  createDemoCookie,
  checkDemoCookie,
  readDocumentCookie,
} from "./corsLab.js"

const ROUTES = [
  { hash: "#/", label: "Главная" },
  { hash: "#/orders", label: "Мои заказы", auth: true },
  { hash: "#/profile", label: "Профиль", auth: true },
  { hash: "#/admin", label: "Admin", admin: true },
  { hash: "#/cors", label: "CORS" },
  { hash: "#/login", label: "Войти", guest: true },
]

const CORS_EXPERIMENTS = {
  "cors-get": testProducts,
  "cors-post": () => testCreateProduct(),
  "cors-cookie": createDemoCookie,
  "cors-cookie-check": checkDemoCookie,
  "cors-document-cookie": readDocumentCookie,
}

async function runCorsExperiment(name) {
  const log = document.querySelector("#cors-log")
  const time = new Date().toLocaleTimeString()

  try {
    const result = await CORS_EXPERIMENTS[name]()

    log.textContent += `[${time}] ${result}\n`
  } catch (error) {
    console.error(error)
    log.textContent += `[${time}] Ошибка: ${error.name}: ${error.message}. Ответ не получен: сервер недоступен или браузер заблокировал его по CORS. Подробности в Console.\n`
  }
}

function link(route) {
  const current = (location.hash || "#/") === route.hash ? ' aria-current="page"' : ""

  return `<a href="${route.hash}"${current}>${route.label}</a>`
}

export function renderNavigation() {
  const nav = document.querySelector("#navigation")
  const auth = getAuthState()

  if (auth.status === "authenticated") {
    const links = ROUTES
      .filter((route) => !route.guest)
      .filter((route) => !route.admin || auth.user.role === "admin")
      .map(link)
      .join("")

    nav.innerHTML = `
      ${links}
      <button id="logout-button" type="button" class="secondary">Выйти</button>
    `

    return
  }

  const links = ROUTES.filter((route) => !route.auth && !route.admin).map(link).join("")
  const loading = auth.status === "loading" ? '<span class="nav__status">Вход...</span>' : ""

  nav.innerHTML = `${links}${loading}`
}

function handleProtectedError(error, element) {
  if (error instanceof APIError && error.status === 401) {
    return
  }

  if (error instanceof APIError && error.status === 403) {
    setStatus(element, "error", `Недостаточно прав (403). Вы по-прежнему вошли как ${getAuthState().user?.name}.`)

    return
  }

  setStatus(element, "error", error.message)
}

async function login(email, password) {
  setLoading()

  try {
    const data = await apiFetch("/auth/login", {
      method: "POST",
      body: {
        email,
        password,
      },
    })

    setAuthenticated(data.user, data.accessToken)
    navigate("#/orders")
  } catch (error) {
    setGuest()

    throw error
  }
}

async function loadCatalog() {
  const status = document.querySelector("#catalog-status")
  const list = document.querySelector("#catalog-list")

  setStatus(status, "loading", "Загрузка...")

  try {
    const products = await apiFetch("/products")

    setStatus(status, "success", `Товаров: ${products.length}`)
    list.innerHTML = ""

    for (const product of products) {
      const stock = product.inStock ? "в наличии" : "нет в наличии"

      list.append(createRow(
        `${product.name} · ${product.price} · ${product.category.name} · ${stock}`,
        [],
        createProductThumb(product)
      ))
    }
  } catch (error) {
    setStatus(status, "error", error.message)
  }
}

async function loadOrdersPage() {
  const container = document.querySelector("#orders")

  if (!container) return

  container.textContent = "Загрузка..."

  try {
    const orders = await apiFetch("/orders/my")

    container.innerHTML = ""

    if (orders.length === 0) {
      container.textContent = "Заказов пока нет"
    }

    for (const order of orders) {
      container.append(createRow(`Заказ #${order.id}: ${order.status} · позиций: ${order.items.length} · сумма: ${order.total}`))
    }
  } catch (error) {
    if (error.status !== 401) {
      container.textContent = error.message
    }
  }
}

async function loadAdminProducts() {
  const status = document.querySelector("#admin-products-status")
  const list = document.querySelector("#admin-products")

  if (!list) return

  setStatus(status, "loading", "Загрузка...")

  try {
    const products = await apiFetch("/products")

    setStatus(status, "success", `Товаров: ${products.length}`)
    list.innerHTML = ""

    for (const product of products) {
      const actions = [createActionButton("Изменить цену", "edit-price", product)]

      if (product.imageName) {
        actions.push(createActionButton("Удалить фото", "delete-image", product))
      }

      actions.push(createActionButton("Удалить", "delete-product", product))

      list.append(createRow(
        `#${product.id} ${product.name} · ${product.price} · ${product.category.name}`,
        actions,
        createProductThumb(product)
      ))
    }

    fillImageProducts(products)
  } catch (error) {
    handleProtectedError(error, status)
  }
}

function fillImageProducts(products) {
  const select = document.querySelector("#image-product")

  if (!select) return

  const selected = select.value

  select.replaceChildren(new Option("Товар", ""))

  for (const product of products) {
    select.append(new Option(`#${product.id} ${product.name}`, product.id))
  }

  select.value = selected
}

async function loadAdminOrders() {
  const status = document.querySelector("#admin-orders-status")
  const list = document.querySelector("#admin-orders")

  setStatus(status, "loading", "Загрузка...")

  try {
    const orders = await apiFetch("/orders")

    setStatus(status, "success", `Заказов: ${orders.length}`)
    list.innerHTML = ""

    for (const order of orders) {
      list.append(createRow(`Заказ #${order.id} · покупатель #${order.userId} · ${order.status} · позиций: ${order.items.length}`))
    }
  } catch (error) {
    handleProtectedError(error, status)
  }
}

async function loadCategories() {
  const select = document.querySelector("#product-category")

  try {
    const categories = await apiFetch("/categories")

    for (const category of categories) {
      select.append(new Option(category.name, category.id))
    }
  } catch (error) {
    setStatus(document.querySelector("#product-status"), "error", `Категории не загружены: ${error.message}`)
  }
}

function loadAdminPage() {
  loadCategories()
  loadAdminProducts()
  loadAdminOrders()
}

function handleRoute() {
  const page = renderRoute()

  renderNavigation()

  if (page === "home") loadCatalog()
  if (page === "orders") loadOrdersPage()
  if (page === "admin") loadAdminPage()
}

async function submitLogin(form) {
  const button = form.querySelector("#login-button")
  const errorBox = document.querySelector("#login-error")
  const email = form.querySelector("#email").value
  const password = form.querySelector("#password").value

  button.disabled = true
  setStatus(errorBox, "loading", "Вход...")

  try {
    await login(email, password)
  } catch (error) {
    setStatus(errorBox, "error", error.message)
    button.disabled = false
  }
}

async function submitProduct(form) {
  const status = document.querySelector("#product-status")
  const button = form.querySelector("#product-button")
  const description = form.querySelector("#product-description").value

  const productData = {
    name: form.querySelector("#product-name").value,
    price: Number(form.querySelector("#product-price").value),
    categoryId: Number(form.querySelector("#product-category").value),
    inStock: form.querySelector("#product-in-stock").checked,
  }

  if (description.trim() !== "") {
    productData.description = description
  }

  button.disabled = true
  setStatus(status, "loading", "Сохранение...")

  try {
    const product = await apiFetch("/products", {
      method: "POST",
      body: productData,
    })

    setStatus(status, "success", `Товар создан: #${product.id} ${product.name}`)
    form.reset()
    await loadAdminProducts()
  } catch (error) {
    handleProtectedError(error, status)
  } finally {
    button.disabled = false
  }
}

async function submitImage(form) {
  const status = document.querySelector("#image-status")
  const output = document.querySelector("#image-response")
  const button = form.querySelector("#image-button")
  const input = form.querySelector("#image-input")
  const productId = form.querySelector("#image-product").value

  const formData = new FormData()
  formData.append("image", input.files[0])

  button.disabled = true
  output.hidden = true
  setStatus(status, "loading", "Загрузка...")

  try {
    const result = await apiFetch(`/products/${productId}/image`, {
      method: "POST",
      body: formData,
    })

    console.log(result)
    setStatus(status, "success", `Изображение загружено для товара #${result.id}`)
    output.textContent = JSON.stringify(result, null, 2)
    output.hidden = false
    input.value = ""
    await loadAdminProducts()
  } catch (error) {
    handleProtectedError(error, status)
  } finally {
    button.disabled = false
  }
}

async function deleteImage(button) {
  const status = document.querySelector("#admin-products-status")

  if (!confirm(`Удалить изображение товара «${button.dataset.name}»?`)) return

  try {
    await apiFetch(`/products/${button.dataset.id}/image`, { method: "DELETE" })
    await loadAdminProducts()
  } catch (error) {
    handleProtectedError(error, status)
  }
}

async function editPrice(button) {
  const status = document.querySelector("#admin-products-status")
  const value = prompt(`Новая цена для «${button.dataset.name}»`, button.dataset.price)

  if (value === null) return

  try {
    await apiFetch(`/products/${button.dataset.id}`, {
      method: "PATCH",
      body: { price: Number(value) },
    })
    await loadAdminProducts()
  } catch (error) {
    handleProtectedError(error, status)
  }
}

async function deleteProduct(button) {
  const status = document.querySelector("#admin-products-status")

  if (!confirm(`Удалить «${button.dataset.name}»?`)) return

  try {
    await apiFetch(`/products/${button.dataset.id}`, { method: "DELETE" })
    await loadAdminProducts()
  } catch (error) {
    handleProtectedError(error, status)
  }
}

async function checkMe() {
  const status = document.querySelector("#me-status")

  setStatus(status, "loading", "Загрузка...")

  try {
    const { user } = await apiFetch("/auth/me")

    setStatus(status, "success", `Сервер подтвердил: #${user.id} ${user.name}, ${user.email}, роль ${user.role}`)
  } catch (error) {
    handleProtectedError(error, status)
  }
}

async function checkAdminOnServer() {
  const status = document.querySelector("#server-check-status")

  setStatus(status, "loading", "Запрос к серверу...")

  try {
    await apiFetch("/orders")
    setStatus(status, "success", "Сервер разрешил доступ.")
  } catch (error) {
    handleProtectedError(error, status)
  }
}

document.addEventListener("submit", (event) => {
  if (event.target.id === "login-form") {
    event.preventDefault()
    submitLogin(event.target)
  }

  if (event.target.id === "product-form") {
    event.preventDefault()
    submitProduct(event.target)
  }

  if (event.target.id === "image-form") {
    event.preventDefault()
    submitImage(event.target)
  }
})

document.addEventListener("click", (event) => {
  const button = event.target.closest("button")

  if (!button) return

  if (button.id === "logout-button") {
    setGuest()
    navigate("#/")
  }

  if (button.id === "me-button") checkMe()
  if (button.id === "server-check-button") checkAdminOnServer()
  if (button.dataset.action === "edit-price") editPrice(button)
  if (button.dataset.action === "delete-image") deleteImage(button)
  if (button.dataset.action === "delete-product") deleteProduct(button)
  if (button.id in CORS_EXPERIMENTS) runCorsExperiment(button.id)
  if (button.id === "cors-clear") document.querySelector("#cors-log").textContent = ""
})

onAuthChange(renderNavigation)
window.addEventListener("hashchange", handleRoute)
window.addEventListener("DOMContentLoaded", handleRoute)
