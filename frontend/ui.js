import { API_URL } from "./api.js"

const ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}

const priceFormat = new Intl.NumberFormat("ru-RU")
const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" })

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char])
}

export function formatPrice(value) {
  return `${priceFormat.format(value)} ₸`
}

export function formatDate(value) {
  return dateFormat.format(new Date(value))
}

export function setStatus(element, state, text) {
  if (!element) return

  element.textContent = text
  element.dataset.state = state
}

export function describeError(error) {
  return error.requestId ? `${error.message} (requestId: ${error.requestId})` : error.message
}

export function imageUrl(product) {
  return `${API_URL}/products/${product.id}/image?v=${encodeURIComponent(product.imageName)}`
}

export function productImageHtml(product, className = "thumb") {
  if (!product.imageName) {
    return `<span class="${className} ${className}--empty">нет фото</span>`
  }

  return `<img class="${className}" src="${imageUrl(product)}" alt="${escapeHtml(product.name)}" loading="lazy" data-product-image>`
}

export function emptyImage(className) {
  const placeholder = document.createElement("span")

  placeholder.className = `${className} ${className}--empty`
  placeholder.textContent = "нет фото"

  return placeholder
}

export function stockBadge(inStock) {
  return inStock
    ? '<span class="badge badge--ok">в наличии</span>'
    : '<span class="badge badge--off">нет в наличии</span>'
}
