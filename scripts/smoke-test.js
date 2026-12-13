// Smoke-тесты после развёртывания: быстрые проверки ключевых сценариев без
// изменения данных. Использование:
//   npm run smoke -- https://internet-shop-api.onrender.com
//   SMOKE_EMAIL=... SMOKE_PASSWORD=... npm run smoke -- http://SERVER_IP
const baseUrl = (process.argv[2] ?? process.env.API_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "")
const { SMOKE_EMAIL: email, SMOKE_PASSWORD: password } = process.env
const TIMEOUT_MS = 15_000

let failed = 0

async function call(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const body = await response.json().catch(() => null)

  return { status: response.status, body }
}

async function check(name, run) {
  const startedAt = Date.now()

  try {
    const detail = await run()

    console.log(`PASS  ${name} (${Date.now() - startedAt} ms)${detail ? ` — ${detail}` : ""}`)
  } catch (error) {
    failed += 1
    console.log(`FAIL  ${name} — ${error.message}`)
  }
}

function expectStatus(result, expected) {
  if (result.status !== expected) {
    throw new Error(`expected ${expected}, got ${result.status} ${JSON.stringify(result.body)}`)
  }
}

console.log(`Smoke tests for ${baseUrl}\n`)

await check("GET /health/live → 200", async () => {
  const result = await call("/health/live")

  expectStatus(result, 200)

  return `version ${result.body.version}, release ${result.body.release}`
})

await check("GET /api/health/ready → 200 (PostgreSQL up)", async () => {
  expectStatus(await call("/api/health/ready"), 200)
})

await check("GET /version → 200", async () => {
  const result = await call("/version")

  expectStatus(result, 200)

  return `${result.body.name} ${result.body.version} (${result.body.release})`
})

await check("GET /api/products → 200 with array", async () => {
  const result = await call("/api/products")

  expectStatus(result, 200)

  if (!Array.isArray(result.body)) throw new Error("body is not an array")

  return `${result.body.length} products`
})

await check("GET /api/products/999999999 → 404", async () => {
  expectStatus(await call("/api/products/999999999"), 404)
})

await check("GET /api/orders without token → 401", async () => {
  expectStatus(await call("/api/orders"), 401)
})

if (email && password) {
  let token

  await check("POST /api/auth/login → 200 with token", async () => {
    const result = await call("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })

    expectStatus(result, 200)
    token = result.body.accessToken

    return `role ${result.body.user.role}`
  })

  if (token) {
    const auth = { headers: { Authorization: `Bearer ${token}` } }

    await check("GET /api/auth/me with token → 200", async () => {
      expectStatus(await call("/api/auth/me", auth), 200)
    })

    await check("GET /api/orders/my with token → 200", async () => {
      expectStatus(await call("/api/orders/my", auth), 200)
    })
  }
} else {
  console.log("SKIP  login checks: set SMOKE_EMAIL and SMOKE_PASSWORD")
}

console.log(failed === 0 ? "\nAll smoke tests passed" : `\n${failed} smoke test(s) failed`)
process.exitCode = failed === 0 ? 0 : 1
