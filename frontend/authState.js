const state = {
  status: "guest",
  user: null,
  accessToken: null,
}

const listeners = new Set()

function notify() {
  for (const listener of listeners) {
    listener(getAuthState())
  }
}

export function getAuthState() {
  return { ...state }
}

export function onAuthChange(listener) {
  listeners.add(listener)
}

export function setLoading() {
  state.status = "loading"
  notify()
}

export function setAuthenticated(user, accessToken) {
  state.status = "authenticated"
  state.user = user
  state.accessToken = accessToken
  notify()
}

export function setGuest() {
  state.status = "guest"
  state.user = null
  state.accessToken = null
  notify()
}

export function getAccessToken() {
  return state.accessToken
}
