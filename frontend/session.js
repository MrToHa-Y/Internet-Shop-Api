// Сеанс хранится в localStorage: после перезагрузки страницы пользователь
// остаётся авторизованным, пока сервер принимает его токен.
const STORAGE_KEY = "shop.session"
const listeners = new Set()

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY))

    return value?.accessToken && value?.user ? value : null
  } catch {
    return null
  }
}

let session = read()

function notify() {
  for (const listener of listeners) {
    listener(session)
  }
}

export function getUser() {
  return session?.user ?? null
}

export function getToken() {
  return session?.accessToken ?? null
}

export function isAuthenticated() {
  return session !== null
}

export function isAdmin() {
  return session?.user.role === "admin"
}

export function startSession(user, accessToken) {
  session = { user, accessToken }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  notify()
}

export function updateUser(user) {
  if (!session) return

  startSession(user, session.accessToken)
}

export function endSession() {
  session = null
  localStorage.removeItem(STORAGE_KEY)
  notify()
}

export function onSessionChange(listener) {
  listeners.add(listener)
}

// Вход или выход в другой вкладке сразу отражается в этой.
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    session = read()
    notify()
  }
})
