import { afterAll, beforeAll, beforeEach, describe, expect, test } from "@jest/globals"

import { app, bearer, loginAs, request } from "../helpers/http.js"
import { closeDatabase, resetDatabase } from "../helpers/testDb.js"

let data
let adminToken
let userToken
let otherToken

beforeAll(async () => {
  await resetDatabase()
  adminToken = await loginAs("admin")
  userToken = await loginAs("user")
  otherToken = await loginAs("other")
})

beforeEach(async () => {
  data = await resetDatabase()
})

afterAll(closeDatabase)

function placeOrder(token, items) {
  return request(app).post("/api/orders").set(bearer(token)).send({ items })
}

describe("POST /api/orders", () => {
  test("customer places order → 201 with server-side prices and total", async () => {
    const response = await placeOrder(userToken, [
      { productId: data.products.mouse.id, quantity: 2 },
      { productId: data.products.laptop.id, quantity: 1 },
    ])

    expect(response.status).toBe(201)
    expect(response.body).toEqual(expect.objectContaining({
      status: "new",
      userId: data.users.user.id,
      total: 2 * 12000 + 420000,
    }))
    expect(response.body.items).toHaveLength(2)
    expect(response.body.user).not.toHaveProperty("passwordHash")
  })

  test("without token → 401", async () => {
    const response = await request(app).post("/api/orders").send({ items: [{ productId: 1, quantity: 1 }] })

    expect(response.status).toBe(401)
  })

  test("empty cart → 400", async () => {
    const response = await placeOrder(userToken, [])

    expect(response.status).toBe(400)
  })

  test("product out of stock → 400", async () => {
    const response = await placeOrder(userToken, [{ productId: data.products.soldOut.id, quantity: 1 }])

    expect(response.status).toBe(400)
    expect(response.body.error).toMatch(/unavailable/)
  })
})

describe("customer orders", () => {
  test("GET /api/orders/my → 200 only own orders", async () => {
    await placeOrder(userToken, [{ productId: data.products.mouse.id, quantity: 1 }])
    await placeOrder(otherToken, [{ productId: data.products.laptop.id, quantity: 1 }])

    const response = await request(app).get("/api/orders/my").set(bearer(userToken))

    expect(response.status).toBe(200)
    expect(response.body).toHaveLength(1)
    expect(response.body[0].userId).toBe(data.users.user.id)
  })

  test("someone else's order → 404", async () => {
    const created = await placeOrder(otherToken, [{ productId: data.products.mouse.id, quantity: 1 }])

    const response = await request(app).get(`/api/orders/my/${created.body.id}`).set(bearer(userToken))

    expect(response.status).toBe(404)
  })
})

describe("admin orders", () => {
  test("customer cannot list all orders → 403", async () => {
    const response = await request(app).get("/api/orders").set(bearer(userToken))

    expect(response.status).toBe(403)
  })

  test("admin lists all orders → 200", async () => {
    await placeOrder(userToken, [{ productId: data.products.mouse.id, quantity: 1 }])
    await placeOrder(otherToken, [{ productId: data.products.mouse.id, quantity: 3 }])

    const response = await request(app).get("/api/orders").set(bearer(adminToken))

    expect(response.status).toBe(200)
    expect(response.body).toHaveLength(2)
  })

  test("deleting product used in order → 409", async () => {
    await placeOrder(userToken, [{ productId: data.products.mouse.id, quantity: 1 }])

    const response = await request(app).delete(`/api/products/${data.products.mouse.id}`).set(bearer(adminToken))

    expect(response.status).toBe(409)
  })
})
