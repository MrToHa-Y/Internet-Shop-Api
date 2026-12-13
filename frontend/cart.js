const STORAGE_KEY = "shop.cart"
const MAX_QUANTITY = 100
const listeners = new Set()

function read() {
  try {
    const items = JSON.parse(localStorage.getItem(STORAGE_KEY))

    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

let items = read()

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))

  for (const listener of listeners) {
    listener(items)
  }
}

function clampQuantity(quantity) {
  return Math.min(Math.max(Math.trunc(quantity) || 1, 1), MAX_QUANTITY)
}

export function getCartItems() {
  return items.map((item) => ({ ...item }))
}

export function getCartCount() {
  return items.reduce((sum, item) => sum + item.quantity, 0)
}

export function getCartTotal() {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0)
}

export function addToCart(product, quantity = 1) {
  const existing = items.find((item) => item.productId === product.id)

  if (existing) {
    existing.quantity = clampQuantity(existing.quantity + quantity)
  } else {
    items.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity: clampQuantity(quantity),
    })
  }

  save()
}

export function setQuantity(productId, quantity) {
  const item = items.find((entry) => entry.productId === productId)

  if (!item) return

  item.quantity = clampQuantity(quantity)
  save()
}

export function removeFromCart(productId) {
  items = items.filter((item) => item.productId !== productId)
  save()
}

// Цена и наличие в корзине — снимок с момента добавления; перед оформлением
// обновляем их по актуальному каталогу.
export function refreshCart(products) {
  const byId = new Map(products.map((product) => [product.id, product]))

  items = items
    .filter((item) => byId.has(item.productId))
    .map((item) => {
      const product = byId.get(item.productId)

      return { ...item, name: product.name, price: product.price, inStock: product.inStock }
    })
  save()
}

export function clearCart() {
  items = []
  save()
}

export function onCartChange(listener) {
  listeners.add(listener)
}

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    items = read()

    for (const listener of listeners) {
      listener(items)
    }
  }
})
