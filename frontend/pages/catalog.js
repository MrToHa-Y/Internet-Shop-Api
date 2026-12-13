import { api } from "../api.js"
import { addToCart } from "../cart.js"
import { describeError, escapeHtml, formatPrice, productImageHtml, setStatus, stockBadge } from "../ui.js"

// Фильтры сохраняются, пока открыта вкладка: возврат из карточки товара их не сбрасывает.
let filters = {}

function productCard(product) {
  return `
    <article class="card">
      <a class="card__image" href="#/products/${product.id}">${productImageHtml(product, "card__img")}</a>
      <div class="card__body">
        <p class="card__category">${escapeHtml(product.category.name)}</p>
        <h3 class="card__title"><a href="#/products/${product.id}">${escapeHtml(product.name)}</a></h3>
        <p class="card__price">${formatPrice(product.price)}</p>
        ${stockBadge(product.inStock)}
      </div>
      <button type="button" class="small" data-add="${product.id}" ${product.inStock ? "" : "disabled"}>В корзину</button>
    </article>
  `
}

async function loadCategories(select) {
  try {
    const categories = await api("/categories")

    for (const category of categories) {
      select.append(new Option(category.name, category.name))
    }

    select.value = filters.category ?? ""
  } catch {
    // Без списка категорий каталог всё равно работает: остаются другие фильтры.
  }
}

async function loadProducts(root) {
  const status = root.querySelector("#catalog-status")
  const grid = root.querySelector("#catalog-grid")

  setStatus(status, "loading", "Загрузка...")

  try {
    const products = await api("/products", { query: filters })

    grid.innerHTML = products.map(productCard).join("")
    setStatus(status, "success", products.length > 0 ? `Найдено товаров: ${products.length}` : "Ничего не найдено")

    grid.onclick = (event) => {
      const button = event.target.closest("[data-add]")

      if (!button) return

      const product = products.find((item) => item.id === Number(button.dataset.add))

      addToCart(product)
      setStatus(status, "success", `«${product.name}» добавлен в корзину`)
    }
  } catch (error) {
    grid.innerHTML = ""
    setStatus(status, "error", describeError(error))
  }
}

function readFilters(form) {
  const data = new FormData(form)

  return {
    search: data.get("search").trim() || undefined,
    category: data.get("category") || undefined,
    inStock: data.get("inStock") ? "true" : undefined,
    minPrice: data.get("minPrice") || undefined,
    maxPrice: data.get("maxPrice") || undefined,
  }
}

export function render(root) {
  root.innerHTML = `
    <section class="panel">
      <h1>Каталог</h1>

      <form id="filters" class="form form--filters">
        <input name="search" type="search" placeholder="Поиск по названию" maxlength="100" value="${escapeHtml(filters.search)}">
        <select name="category" aria-label="Категория">
          <option value="">Все категории</option>
        </select>
        <input name="minPrice" type="number" min="0" step="1" placeholder="Цена от" value="${escapeHtml(filters.minPrice)}">
        <input name="maxPrice" type="number" min="0" step="1" placeholder="Цена до" value="${escapeHtml(filters.maxPrice)}">
        <label class="check">
          <input name="inStock" type="checkbox" ${filters.inStock ? "checked" : ""}>
          Только в наличии
        </label>
        <div class="actions">
          <button type="submit">Применить</button>
          <button type="reset" class="secondary">Сбросить</button>
        </div>
      </form>

      <p id="catalog-status" class="status" role="status"></p>
    </section>

    <section id="catalog-grid" class="grid"></section>
  `

  const form = root.querySelector("#filters")

  form.addEventListener("submit", (event) => {
    event.preventDefault()
    filters = readFilters(form)
    loadProducts(root)
  })

  form.addEventListener("reset", () => {
    filters = {}
    // reset очищает поля после обработчика, поэтому загрузку откладываем.
    setTimeout(() => loadProducts(root))
  })

  loadCategories(form.elements.category)
  loadProducts(root)
}
