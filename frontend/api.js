import { API_URL } from "./config.js"
import { getAccessToken, setGuest } from "./authState.js"
import { navigate } from "./router.js"

const SESSION_EXPIRED = "Сессия истекла. Войдите снова."

export class APIError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

function getErrorMessage(data, status) {
  const message = data?.error ?? data?.message ?? `HTTP ${status}`

  if (Array.isArray(data?.details) && data.details.length > 0) {
    const details = data.details.map((detail) => (
      detail.fields ? `${detail.msg}: ${detail.fields.map((field) => field.path).join(", ")}` : detail.msg
    ))

    return `${message}: ${details.join(", ")}`
  }

  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return `${message}: ${data.errors.join(", ")}`
  }

  return message
}

function prepareBody(body) {
  if (body === undefined) {
    return { body: undefined, headers: {} }
  }

  if (body instanceof FormData) {
    return { body, headers: {} }
  }

  return {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  }
}

export async function apiFetch(path, { body, headers = {}, ...options } = {}) {
  const token = getAccessToken()
  const prepared = prepareBody(body)
  let response

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...prepared.headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: prepared.body,
    })
  } catch {
    throw new APIError("Сервер недоступен или ответ заблокирован CORS (подробности в Console)", 0)
  }

  let data = null

  if (response.status !== 204) {
    data = await response.json().catch(() => null)
  }

  if (response.status === 401 && token) {
    setGuest()
    navigate("#/login", SESSION_EXPIRED)

    throw new APIError(SESSION_EXPIRED, 401)
  }

  if (!response.ok) {
    throw new APIError(getErrorMessage(data, response.status), response.status)
  }

  return data
}
