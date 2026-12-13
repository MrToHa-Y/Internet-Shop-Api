import { afterAll, beforeAll, beforeEach, describe, expect, test } from "@jest/globals"

import { app, bearer, loginAs, request } from "../helpers/http.js"
import { closeDatabase, resetDatabase } from "../helpers/testDb.js"

let data
let adminToken

beforeAll(async () => {
  await resetDatabase()
  adminToken = await loginAs("admin")
})

beforeEach(async () => {
  data = await resetDatabase()
})

afterAll(closeDatabase)

describe("categories", () => {
  test("GET /api/categories → 200", async () => {
    const response = await request(app).get("/api/categories")

    expect(response.status).toBe(200)
    expect(response.body.map((category) => category.name)).toEqual(["Accessories", "Laptops"])
  })

  test("admin creates category → 201", async () => {
    const response = await request(app).post("/api/categories").set(bearer(adminToken)).send({ name: "Monitors" })

    expect(response.status).toBe(201)
    expect(response.body).toEqual(expect.objectContaining({ id: expect.any(Number), name: "Monitors" }))
  })

  test("same name in other case → 409", async () => {
    const response = await request(app).post("/api/categories").set(bearer(adminToken)).send({ name: "LAPTOPS" })

    expect(response.status).toBe(409)
  })

  test("category with products cannot be deleted → 409", async () => {
    const response = await request(app)
      .delete(`/api/categories/${data.categories.accessories.id}`)
      .set(bearer(adminToken))

    expect(response.status).toBe(409)
    expect(response.body.error).toBe("Category has products")
  })

  test("unknown category → 404", async () => {
    const response = await request(app).get("/api/categories/999999")

    expect(response.status).toBe(404)
  })
})
