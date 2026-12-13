import { endSession, getToken } from "./session.js"

// Клиент раздаётся самим API, поэтому запросы идут на тот же origin.
export const API_URL = "/api"

let unauthorizedHandler = () => {}

export class ApiError extends Error {
  constructor(message, status, requestId) {
    super(message)
    this.status = status
    this.requestId = requestId
  }
}

export function onUnauthorized(handler) {
  unauthorizedHandler = handler
}

function errorMessage(data, status) {
  const message = data?.error ?? `HTTP ${status}`

  if (!Array.isArray(data?.details) || data.details.length === 0) {
    return message
  }

  const details = data.details.map((detail) => (
    detail.fields ? `${detail.msg}: ${detail.fields.map((field) => field.path).join(", ")}` : detail.msg
  ))

  return `${message}: ${details.join("; ")}`
}

function buildUrl(path, query) {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, value)
    }
  }

  const search = params.toString()

  return `${API_URL}${path}${search ? `?${search}` : ""}`
}

export async function api(path, { method = "GET", body, query } = {}) {
  const token = getToken()
  const headers = {}

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (body !== undefined && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json"
  }

  let response

  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError("Сервер недоступен. Проверьте подключение и повторите попытку.", 0)
  }

  const data = await response.json().catch(() => null)

  // Токен отклонён (истёк или подделан): завершаем сеанс и отправляем на вход.
  // Параллельные запросы с тем же токеном повторно сеанс не завершают.
  if (response.status === 401 && token) {
    if (getToken() === token) {
      endSession()
      unauthorizedHandler()
    }

    throw new ApiError("Сессия истекла. Войдите снова.", 401)
  }

  if (!response.ok) {
    throw new ApiError(errorMessage(data, response.status), response.status, data?.requestId)
  }

  return data
}
