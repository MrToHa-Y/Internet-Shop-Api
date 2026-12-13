import { api } from "../api.js"
import { navigate, takeLoginContext } from "../router.js"
import { startSession } from "../session.js"
import { describeError, setStatus } from "../ui.js"

async function signIn(email, password, returnTo) {
  const { user, accessToken } = await api("/auth/login", {
    method: "POST",
    body: { email, password },
  })

  startSession(user, accessToken)
  navigate(returnTo ?? "#/")
}

function bindForm(form, status, submit) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault()

    const button = form.querySelector("button[type=submit]")

    button.disabled = true
    setStatus(status, "loading", "Отправка...")

    try {
      await submit(new FormData(form))
    } catch (error) {
      setStatus(status, "error", describeError(error))
      button.disabled = false
    }
  })
}

export function renderLogin(root) {
  const { message, returnTo } = takeLoginContext()

  root.innerHTML = `
    <section class="panel narrow">
      <h1>Вход</h1>

      <form id="login-form" class="form form--stack">
        <input name="email" type="email" required placeholder="Email" autocomplete="username">
        <input name="password" type="password" required placeholder="Пароль" autocomplete="current-password">
        <button type="submit">Войти</button>
      </form>

      <p id="login-status" class="status" role="status"></p>
      <p class="lead">Нет аккаунта? <a href="#/register">Зарегистрироваться</a></p>
    </section>
  `

  const status = root.querySelector("#login-status")

  if (message) {
    setStatus(status, "error", message)
  }

  bindForm(root.querySelector("#login-form"), status, (data) => (
    signIn(data.get("email"), data.get("password"), returnTo)
  ))
}

export function renderRegister(root) {
  root.innerHTML = `
    <section class="panel narrow">
      <h1>Регистрация</h1>

      <form id="register-form" class="form form--stack">
        <input name="name" required maxlength="100" placeholder="Имя" autocomplete="name">
        <input name="email" type="email" required maxlength="150" placeholder="Email" autocomplete="email">
        <input name="password" type="password" required minlength="8" maxlength="128" placeholder="Пароль (не менее 8 символов)" autocomplete="new-password">
        <input name="confirm" type="password" required minlength="8" maxlength="128" placeholder="Повторите пароль" autocomplete="new-password">
        <button type="submit">Создать аккаунт</button>
      </form>

      <p id="register-status" class="status" role="status"></p>
      <p class="lead">Уже есть аккаунт? <a href="#/login">Войти</a></p>
    </section>
  `

  const status = root.querySelector("#register-status")

  bindForm(root.querySelector("#register-form"), status, async (data) => {
    const email = data.get("email")
    const password = data.get("password")

    if (password !== data.get("confirm")) {
      throw new Error("Пароли не совпадают")
    }

    await api("/auth/register", {
      method: "POST",
      body: { name: data.get("name"), email, password },
    })

    await signIn(email, password, "#/")
  })
}
