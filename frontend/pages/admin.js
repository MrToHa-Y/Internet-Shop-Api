import { api } from "../api.js"
import { describeError, escapeHtml, formatPrice, productImageHtml, setStatus } from "../ui.js"
import { orderHtml } from "./orders.js"

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const IMAGE_TYPES = ["image/jpeg", "image/png"]

const state = {
  products: [],
  categories: [],
  editingId: null,
}

function productRow(product) {
  return `
    <tr>
      <td>${productImageHtml(product)}</td>
      <td>#${product.id}</td>
      <td>${escapeHtml(product.name)}<br><small>${escapeHtml(product.category.name)}</small></td>
      <td>${formatPrice(product.price)}</td>
      <td>${product.inStock ? "да" : "нет"}</td>
      <td>
        <div class="row__actions">
          <button type="button" class="small" data-edit="${product.id}">Изменить</button>
          ${product.imageName ? `<button type="button" class="small" data-delete-image="${product.id}">Удалить фото</button>` : ""}
          <button type="button" class="small" data-delete="${product.id}">Удалить</button>
        </div>
      </td>
    </tr>
  `
}

function categoryRow(category) {
  return `
    <li class="row">
      <span>${escapeHtml(category.name)}</span>
      <button type="button" class="small" data-delete-category="${category.id}">Удалить</button>
    </li>
  `
}

function fillSelect(select, items, placeholder, toOption) {
  const selected = select.value

  select.replaceChildren(new Option(placeholder, ""), ...items.map(toOption))
  select.value = selected
}

function resetProductForm(page) {
  const form = page.querySelector("#product-form")

  state.editingId = null
  form.reset()
  page.querySelector("#product-form-title").textContent = "Новый товар"
  page.querySelector("#product-submit").textContent = "Добавить"
  page.querySelector("#product-cancel").hidden = true
}

function startEditing(page, product) {
  const form = page.querySelector("#product-form")

  state.editingId = product.id
  form.elements.name.value = product.name
  form.elements.price.value = product.price
  form.elements.categoryId.value = product.categoryId
  form.elements.description.value = product.description ?? ""
  form.elements.inStock.checked = product.inStock
  page.querySelector("#product-form-title").textContent = `Редактирование товара #${product.id}`
  page.querySelector("#product-submit").textContent = "Сохранить"
  page.querySelector("#product-cancel").hidden = false
  form.scrollIntoView({ behavior: "smooth" })
}

async function loadProducts(page) {
  const status = page.querySelector("#products-status")

  try {
    state.products = await api("/products")
    page.querySelector("#products-table").innerHTML = state.products.map(productRow).join("")
    fillSelect(page.querySelector("#image-product"), state.products, "Товар", (product) => (
      new Option(`#${product.id} ${product.name}`, product.id)
    ))
    setStatus(status, "success", `Товаров: ${state.products.length}`)
  } catch (error) {
    setStatus(status, "error", describeError(error))
  }
}

async function loadCategories(page) {
  try {
    state.categories = await api("/categories")
    page.querySelector("#categories-list").innerHTML = state.categories.map(categoryRow).join("")
    fillSelect(page.querySelector("#product-category"), state.categories, "Категория", (category) => (
      new Option(category.name, category.id)
    ))
  } catch (error) {
    setStatus(page.querySelector("#categories-status"), "error", describeError(error))
  }
}

async function loadOrders(page) {
  const status = page.querySelector("#admin-orders-status")

  try {
    const orders = await api("/orders")

    page.querySelector("#admin-orders").innerHTML = orders
      .map((order) => orderHtml(order, { showCustomer: true }))
      .join("")
    setStatus(status, "success", `Заказов: ${orders.length}`)
  } catch (error) {
    setStatus(status, "error", describeError(error))
  }
}

// Ошибка 401 уже обработана в api(): сеанс завершён и открыт вход.
async function run(status, pendingText, action) {
  setStatus(status, "loading", pendingText)

  try {
    setStatus(status, "success", await action())
  } catch (error) {
    if (error.status !== 401) {
      setStatus(status, "error", describeError(error))
    }
  }
}

function readProductForm(form) {
  const description = form.elements.description.value.trim()

  return {
    name: form.elements.name.value.trim(),
    price: Number(form.elements.price.value),
    categoryId: Number(form.elements.categoryId.value),
    description: description === "" ? null : description,
    inStock: form.elements.inStock.checked,
  }
}

function checkImageFile(file) {
  if (!file) return "Выберите файл"
  if (!IMAGE_TYPES.includes(file.type)) return "Допустимы только JPEG и PNG"
  if (file.size > MAX_IMAGE_SIZE) return "Файл больше 5 MB"

  return null
}

function bindEvents(page) {
  const productStatus = page.querySelector("#product-status")
  const tableStatus = page.querySelector("#products-status")

  page.querySelector("#product-form").addEventListener("submit", (event) => {
    event.preventDefault()

    const body = readProductForm(event.target)
    const editingId = state.editingId

    run(productStatus, "Сохранение...", async () => {
      const product = editingId
        ? await api(`/products/${editingId}`, { method: "PATCH", body })
        : await api("/products", { method: "POST", body })

      resetProductForm(page)
      await loadProducts(page)

      return `${editingId ? "Сохранён" : "Создан"} товар #${product.id} ${product.name}`
    })
  })

  page.querySelector("#product-cancel").addEventListener("click", () => resetProductForm(page))

  page.querySelector("#image-form").addEventListener("submit", (event) => {
    event.preventDefault()

    const form = event.target
    const status = page.querySelector("#image-status")
    const file = form.elements.image.files[0]
    const problem = checkImageFile(file)

    if (problem) {
      return setStatus(status, "error", problem)
    }

    const body = new FormData()

    body.append("image", file)

    run(status, "Загрузка...", async () => {
      const result = await api(`/products/${form.elements.productId.value}/image`, { method: "POST", body })

      form.elements.image.value = ""
      await loadProducts(page)

      return `Изображение загружено для товара #${result.id} (${(result.imageSize / 1024).toFixed(1)} КБ)`
    })
  })

  page.querySelector("#category-form").addEventListener("submit", (event) => {
    event.preventDefault()

    const form = event.target

    run(page.querySelector("#categories-status"), "Сохранение...", async () => {
      const category = await api("/categories", { method: "POST", body: { name: form.elements.name.value.trim() } })

      form.reset()
      await loadCategories(page)

      return `Категория «${category.name}» создана`
    })
  })

  page.addEventListener("click", (event) => {
    const button = event.target.closest("button")

    if (!button) return

    const { edit, delete: remove, deleteImage, deleteCategory } = button.dataset

    if (edit) {
      startEditing(page, state.products.find((product) => product.id === Number(edit)))
    }

    if (remove && confirm(`Удалить товар #${remove}?`)) {
      run(tableStatus, "Удаление...", async () => {
        await api(`/products/${remove}`, { method: "DELETE" })
        await loadProducts(page)

        return `Товар #${remove} удалён`
      })
    }

    if (deleteImage && confirm(`Удалить изображение товара #${deleteImage}?`)) {
      run(tableStatus, "Удаление изображения...", async () => {
        await api(`/products/${deleteImage}/image`, { method: "DELETE" })
        await loadProducts(page)

        return `Изображение товара #${deleteImage} удалено`
      })
    }

    if (deleteCategory && confirm("Удалить категорию?")) {
      run(page.querySelector("#categories-status"), "Удаление...", async () => {
        await api(`/categories/${deleteCategory}`, { method: "DELETE" })
        await loadCategories(page)

        return "Категория удалена"
      })
    }
  })
}

export function render(root) {
  root.innerHTML = `
    <div id="admin-page" class="stack">
      <section class="panel">
        <h1>Управление магазином</h1>
        <p class="lead">Страница видна только администратору, но каждое действие сервер проверяет сам.</p>
      </section>

      <section class="panel">
        <h2 id="product-form-title">Новый товар</h2>

        <form id="product-form" class="form form--product">
          <input name="name" required minlength="2" maxlength="150" placeholder="Название">
          <input name="price" type="number" required min="1" step="1" placeholder="Цена, ₸">
          <select id="product-category" name="categoryId" required aria-label="Категория">
            <option value="">Категория</option>
          </select>
          <textarea name="description" maxlength="2000" rows="2" placeholder="Описание (необязательно)"></textarea>
          <label class="check">
            <input name="inStock" type="checkbox" checked>
            В наличии
          </label>
          <div class="actions">
            <button id="product-submit" type="submit">Добавить</button>
            <button id="product-cancel" type="button" class="secondary" hidden>Отмена</button>
          </div>
        </form>

        <p id="product-status" class="status" role="status"></p>
      </section>

      <section class="panel">
        <h2>Изображение товара</h2>
        <p class="lead">Один файл JPEG или PNG до 5 MB. Сервер проверяет тип, размер и содержимое, имя файла создаёт сам.</p>

        <form id="image-form" class="form form--image">
          <select id="image-product" name="productId" required aria-label="Товар">
            <option value="">Товар</option>
          </select>
          <input name="image" type="file" accept="image/jpeg,image/png" required>
          <button type="submit">Загрузить</button>
        </form>

        <p id="image-status" class="status" role="status"></p>
      </section>

      <section class="panel">
        <h2>Товары</h2>
        <p id="products-status" class="status" role="status"></p>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th></th><th>ID</th><th>Товар</th><th>Цена</th><th>В наличии</th><th></th></tr>
            </thead>
            <tbody id="products-table"></tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <h2>Категории</h2>
        <form id="category-form" class="form form--inline">
          <input name="name" required maxlength="100" placeholder="Новая категория">
          <button type="submit">Добавить</button>
        </form>
        <p id="categories-status" class="status" role="status"></p>
        <ul id="categories-list" class="list"></ul>
      </section>

      <section class="panel">
        <h2>Все заказы</h2>
        <p id="admin-orders-status" class="status" role="status"></p>
        <div id="admin-orders" class="list"></div>
      </section>
    </div>
  `

  const page = root.querySelector("#admin-page")

  state.editingId = null
  bindEvents(page)
  loadCategories(page)
  loadProducts(page)
  loadOrders(page)
}
