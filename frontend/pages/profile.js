import { api } from "../api.js"
import { getUser, updateUser } from "../session.js"
import { describeError, escapeHtml, setStatus } from "../ui.js"

export function render(root) {
  const user = getUser()

  root.innerHTML = `
    <section class="panel narrow">
      <h1>Профиль</h1>

      <dl class="profile">
        <dt>Имя</dt>
        <dd>${escapeHtml(user.name)}</dd>
        <dt>Email</dt>
        <dd>${escapeHtml(user.email)}</dd>
        <dt>Роль</dt>
        <dd>${user.role === "admin" ? "администратор" : "покупатель"}</dd>
      </dl>

      <div class="actions">
        <button id="me-button" type="button" class="secondary">Проверить сеанс на сервере</button>
      </div>

      <p id="me-status" class="status" role="status"></p>
    </section>
  `

  root.querySelector("#me-button").addEventListener("click", async () => {
    const status = root.querySelector("#me-status")

    setStatus(status, "loading", "Запрос GET /api/auth/me...")

    try {
      const { user: current } = await api("/auth/me")

      updateUser(current)
      setStatus(status, "success", `Сеанс действителен: ${current.email}`)
    } catch (error) {
      if (error.status !== 401) {
        setStatus(status, "error", describeError(error))
      }
    }
  })
}
