import { API_URL } from "./config.js"

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char])
}

export function setStatus(element, state, text) {
  if (!element) {
    return
  }

  element.textContent = text
  element.dataset.state = state
}

export function createProductThumb(product) {
  if (!product.imageName) {
    const empty = document.createElement("span")

    empty.className = "thumb thumb--empty"
    empty.textContent = "нет фото"

    return empty
  }

  const image = document.createElement("img")

  image.className = "thumb"
  image.src = `${API_URL}/products/${product.id}/image?v=${encodeURIComponent(product.imageName)}`
  image.alt = product.name
  image.loading = "lazy"

  return image
}

export function createRow(text, actions = [], thumb = null) {
  const row = document.createElement("div")
  const label = document.createElement("span")

  row.className = "row"
  label.textContent = text

  if (thumb) {
    const main = document.createElement("span")

    main.className = "row__main"
    main.append(thumb, label)
    row.append(main)
  } else {
    row.append(label)
  }

  if (actions.length > 0) {
    const box = document.createElement("span")

    box.className = "row__actions"
    box.append(...actions)
    row.append(box)
  }

  return row
}

export function createActionButton(text, action, product) {
  const button = document.createElement("button")

  button.type = "button"
  button.className = "small"
  button.textContent = text
  button.dataset.action = action
  button.dataset.id = product.id
  button.dataset.name = product.name
  button.dataset.price = product.price

  return button
}

export function renderHome(app) {
  app.innerHTML = `
    <section class="panel">
      <h1>Internet Shop</h1>
      <p class="lead">Главная страница. Каталог открыт всем. Заказы и профиль доступны после входа, управление товарами — администратору.</p>
    </section>

    <section class="panel">
      <h2>Каталог</h2>
      <p id="catalog-status" class="status" role="status"></p>
      <div id="catalog-list" class="list"></div>
    </section>
  `
}

export function renderLogin(app, message = "") {
  app.innerHTML = `
    <section class="panel">
      <h1>Вход</h1>

      <form id="login-form" class="form form--login">
        <input id="email" type="email" required placeholder="Email" autocomplete="username">
        <input id="password" type="password" required placeholder="Password" autocomplete="current-password">
        <button id="login-button" type="submit">Войти</button>
      </form>

      <p id="login-error" class="status" role="status" ${message ? 'data-state="error"' : ""}>${escapeHtml(message)}</p>
    </section>
  `
}

export function renderProfile(app, user) {
  app.innerHTML = `
    <section class="panel">
      <h1>Профиль</h1>

      <dl class="profile">
        <dt>Имя</dt>
        <dd id="profile-name">${escapeHtml(user.name)}</dd>
        <dt>Email</dt>
        <dd id="profile-email">${escapeHtml(user.email)}</dd>
        <dt>Роль</dt>
        <dd id="profile-role">${escapeHtml(user.role)}</dd>
      </dl>

      <div class="actions">
        <button id="me-button" type="button">Проверить на сервере (GET /api/auth/me)</button>
      </div>

      <p id="me-status" class="status" role="status"></p>
    </section>
  `
}

export function renderOrders(app) {
  app.innerHTML = `
    <section class="panel">
      <h1>Мои заказы</h1>
      <div id="orders" class="list"></div>
    </section>
  `
}

export function renderAdmin(app) {
  app.innerHTML = `
    <section class="panel">
      <h1>Admin Panel</h1>
      <p class="lead">Страница видна только администратору. Каждое действие сервер всё равно проверяет сам.</p>
    </section>

    <section class="panel">
      <h2>Добавить товар</h2>

      <form id="product-form" class="form form--product">
        <input id="product-name" placeholder="Название" required>
        <input id="product-price" type="number" min="1" step="1" placeholder="Цена" required>
        <select id="product-category" aria-label="Категория" required>
          <option value="">Категория</option>
        </select>
        <input id="product-description" placeholder="Описание (необязательно)">

        <label class="check">
          <input id="product-in-stock" type="checkbox" checked>
          В наличии
        </label>

        <button id="product-button" type="submit">Добавить</button>
      </form>

      <p id="product-status" class="status" role="status"></p>
    </section>

    <section class="panel">
      <h2>Изображение товара</h2>
      <p class="lead">Один файл JPEG или PNG до 5 MB. Сервер сам проверяет тип, размер и содержимое файла.</p>

      <form id="image-form" class="form form--image">
        <select id="image-product" aria-label="Товар" required>
          <option value="">Товар</option>
        </select>
        <input id="image-input" type="file" name="image" accept="image/jpeg,image/png" required>
        <button id="image-button" type="submit">Загрузить</button>
      </form>

      <p id="image-status" class="status" role="status"></p>
      <pre id="image-response" class="log" hidden></pre>
    </section>

    <section class="panel">
      <h2>Товары</h2>
      <p id="admin-products-status" class="status" role="status"></p>
      <div id="admin-products" class="list"></div>
    </section>

    <section class="panel">
      <h2>Все заказы</h2>
      <p id="admin-orders-status" class="status" role="status"></p>
      <div id="admin-orders" class="list"></div>
    </section>
  `
}

export function renderForbidden(app) {
  app.innerHTML = `
    <section class="panel">
      <h1>403</h1>
      <p class="lead">Недостаточно прав</p>

      <div class="actions">
        <button id="server-check-button" type="button">Проверить на сервере (GET /api/orders)</button>
      </div>

      <p id="server-check-status" class="status" role="status"></p>
    </section>
  `
}

export function renderLoading(app) {
  app.innerHTML = `<section class="panel"><p>Загрузка...</p></section>`
}

function describeOrigin(url) {
  const { protocol, hostname, port, origin } = new URL(url)

  return `
    <tr>
      <td>${escapeHtml(origin)}</td>
      <td>${escapeHtml(protocol.replace(":", ""))}</td>
      <td>${escapeHtml(hostname)}</td>
      <td>${escapeHtml(port)}</td>
    </tr>
  `
}

export function renderCors(app, { frontendUrl, backendUrl }) {
  const same = new URL(frontendUrl).origin === new URL(backendUrl).origin

  app.innerHTML = `
    <section class="panel">
      <h1>CORS</h1>

      <table class="table">
        <thead>
          <tr><th>Origin</th><th>Scheme</th><th>Host</th><th>Port</th></tr>
        </thead>
        <tbody>
          ${describeOrigin(frontendUrl)}
          ${describeOrigin(backendUrl)}
        </tbody>
      </table>

      <p class="lead">${same ? "Origins совпадают: CORS не нужен." : "Origins различаются: браузер применяет Same-Origin Policy и CORS."}</p>
    </section>

    <section class="panel">
      <h2>Эксперименты</h2>

      <div class="actions">
        <button id="cors-get" type="button">testProducts() — GET</button>
        <button id="cors-post" type="button">testCreateProduct() — POST + Bearer</button>
        <button id="cors-cookie" type="button">createDemoCookie() — credentials</button>
        <button id="cors-cookie-check" type="button">Отправить cookie на сервер</button>
        <button id="cors-document-cookie" type="button">document.cookie</button>
        <button id="cors-clear" type="button" class="secondary">Очистить</button>
      </div>

      <pre id="cors-log" class="log"></pre>
    </section>
  `
}
