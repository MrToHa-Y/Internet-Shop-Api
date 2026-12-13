import { api } from "../api.js"
import { addToCart } from "../cart.js"
import { describeError, escapeHtml, formatPrice, productImageHtml, setStatus, stockBadge } from "../ui.js"

function productHtml(product) {
  return `
    <section class="panel product">
      <div class="product__image">${productImageHtml(product, "product__img")}</div>

      <div class="product__info">
        <p class="card__category">${escapeHtml(product.category.name)}</p>
        <h1>${escapeHtml(product.name)}</h1>
        <p class="product__price">${formatPrice(product.price)}</p>
        ${stockBadge(product.inStock)}
        <p class="product__description">${escapeHtml(product.description || "Описание пока не добавлено.")}</p>

        <form id="add-form" class="form form--inline">
          <input id="quantity" name="quantity" type="number" min="1" max="100" step="1" value="1" aria-label="Количество" ${product.inStock ? "" : "disabled"}>
          <button type="submit" ${product.inStock ? "" : "disabled"}>Добавить в корзину</button>
        </form>

        <p id="product-status" class="status" role="status"></p>
      </div>
    </section>
  `
}

export async function render(root, [id]) {
  root.innerHTML = `
    <p><a href="#/">← Каталог</a></p>
    <div id="product"><section class="panel"><p>Загрузка...</p></section></div>
  `

  const container = root.querySelector("#product")

  try {
    const product = await api(`/products/${id}`)

    container.innerHTML = productHtml(product)

    container.querySelector("#add-form").addEventListener("submit", (event) => {
      event.preventDefault()

      const quantity = Number(event.target.elements.quantity.value)

      addToCart(product, quantity)
      setStatus(container.querySelector("#product-status"), "success", `Добавлено в корзину: ${quantity} шт.`)
    })
  } catch (error) {
    container.innerHTML = `
      <section class="panel">
        <h1>${error.status === 404 ? "Товар не найден" : "Ошибка"}</h1>
        <p id="product-error" class="status" role="status"></p>
      </section>
    `
    setStatus(container.querySelector("#product-error"), "error", describeError(error))
  }
}
