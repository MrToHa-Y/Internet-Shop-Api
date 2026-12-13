import { API_URL } from "./config.js"
import { getAccessToken } from "./authState.js"

export async function testProducts() {
  const response = await fetch(`${API_URL}/products`)
  const data = await response.json()

  console.log(data)

  return `GET /api/products → ${response.status}, товаров: ${data.length}`
}

export async function testCreateProduct(accessToken = getAccessToken()) {
  if (!accessToken) {
    return "POST /api/products не отправлен: войдите как администратор"
  }

  const response = await fetch(`${API_URL}/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      name: "USB Hub",
      price: 12000,
      categoryId: 1,
      inStock: true,
    }),
  })

  console.log(response.status)

  const data = await response.json()

  console.log(data)

  if (!response.ok) {
    return `POST /api/products → ${response.status}: ${data.error ?? data.message}`
  }

  return `POST /api/products → ${response.status}, создан товар #${data.id} ${data.name}`
}

export async function createDemoCookie() {
  const response = await fetch(`${API_URL}/demo-cookie`, {
    method: "POST",
    credentials: "include",
  })
  const data = await response.json()

  console.log(data)

  return `POST /api/demo-cookie → ${response.status}: ${data.message}`
}

export async function checkDemoCookie() {
  const response = await fetch(`${API_URL}/demo-cookie`, {
    credentials: "include",
  })
  const data = await response.json()

  console.log(data)

  return `GET /api/demo-cookie → сервер ${data.cookieReceived ? "получил" : "не получил"} cookie demo_session`
}

export function readDocumentCookie() {
  console.log(document.cookie)

  return `document.cookie = "${document.cookie}"`
}
