import { afterAll, beforeAll, beforeEach, describe, expect, test } from "@jest/globals"

import { app, bearer, loginAs, PNG_IMAGE, request } from "../helpers/http.js"
import { closeDatabase, prisma, resetDatabase } from "../helpers/testDb.js"

let data
let adminToken
let userToken

beforeAll(async () => {
  await resetDatabase()
  adminToken = await loginAs("admin")
  userToken = await loginAs("user")
})

beforeEach(async () => {
  data = await resetDatabase()
})

afterAll(closeDatabase)

describe("GET /api/products", () => {
  test("returns catalog → 200", async () => {
    const response = await request(app).get("/api/products")

    expect(response.status).toBe(200)
    expect(response.body).toHaveLength(3)
    expect(response.body[0]).toEqual(expect.objectContaining({
      id: expect.any(Number),
      name: expect.any(String),
      price: expect.any(Number),
      category: expect.objectContaining({ name: expect.any(String) }),
    }))
  })

  test("applies category, availability and price filters", async () => {
    const response = await request(app)
      .get("/api/products")
      .query({ category: "accessories", inStock: "true", maxPrice: 50000 })

    expect(response.status).toBe(200)
    expect(response.body.map((product) => product.name)).toEqual(["Wireless Mouse"])
  })

  test("invalid filter → 400", async () => {
    const response = await request(app).get("/api/products").query({ minPrice: "cheap" })

    expect(response.status).toBe(400)
  })
})

describe("GET /api/products/:id", () => {
  test("existing product → 200", async () => {
    const response = await request(app).get(`/api/products/${data.products.laptop.id}`)

    expect(response.status).toBe(200)
    expect(response.body).toEqual(expect.objectContaining({
      id: data.products.laptop.id,
      name: "Laptop Pro",
      description: "16 GB RAM",
    }))
  })

  test("unknown id → 404", async () => {
    const response = await request(app).get("/api/products/999999")

    expect(response.status).toBe(404)
    expect(response.body.error).toBe("Product not found")
  })

  test("non-numeric id → 400", async () => {
    const response = await request(app).get("/api/products/abc")

    expect(response.status).toBe(400)
  })
})

describe("POST /api/products", () => {
  const newProduct = () => ({ name: "USB Hub", price: 15500, categoryId: data.categories.accessories.id })

  test("without token → 401", async () => {
    const response = await request(app).post("/api/products").send(newProduct())

    expect(response.status).toBe(401)
  })

  test("with user token → 403", async () => {
    const response = await request(app).post("/api/products").set(bearer(userToken)).send(newProduct())

    expect(response.status).toBe(403)
  })

  test("with admin token → 201 and product saved", async () => {
    const response = await request(app).post("/api/products").set(bearer(adminToken)).send(newProduct())

    expect(response.status).toBe(201)
    expect(response.body).toEqual(expect.objectContaining({ id: expect.any(Number), name: "USB Hub", inStock: true }))
    await expect(prisma.product.count({ where: { name: "USB Hub" } })).resolves.toBe(1)
  })

  test("invalid body → 400", async () => {
    const response = await request(app)
      .post("/api/products")
      .set(bearer(adminToken))
      .send({ name: "X", price: 0, categoryId: data.categories.accessories.id })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe("Validation failed")
  })

  test("unknown category → 400", async () => {
    const response = await request(app)
      .post("/api/products")
      .set(bearer(adminToken))
      .send({ ...newProduct(), categoryId: 999999 })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe("Category not found")
  })
})

describe("PATCH and DELETE /api/products/:id", () => {
  test("admin changes price → 200", async () => {
    const response = await request(app)
      .patch(`/api/products/${data.products.mouse.id}`)
      .set(bearer(adminToken))
      .send({ price: 11000, inStock: false })

    expect(response.status).toBe(200)
    expect(response.body).toEqual(expect.objectContaining({ price: 11000, inStock: false }))
  })

  test("admin deletes product → 200, then it is gone", async () => {
    const response = await request(app)
      .delete(`/api/products/${data.products.soldOut.id}`)
      .set(bearer(adminToken))

    expect(response.status).toBe(200)

    const after = await request(app).get(`/api/products/${data.products.soldOut.id}`)

    expect(after.status).toBe(404)
  })

  test("deleting unknown product → 404", async () => {
    const response = await request(app).delete("/api/products/999999").set(bearer(adminToken))

    expect(response.status).toBe(404)
  })
})

describe("product images", () => {
  test("admin uploads PNG → 201, image is served with its type", async () => {
    const upload = await request(app)
      .post(`/api/products/${data.products.mouse.id}/image`)
      .set(bearer(adminToken))
      .attach("image", PNG_IMAGE, { filename: "../../evil name.png", contentType: "image/png" })

    expect(upload.status).toBe(201)
    expect(upload.body.imageName).toMatch(/^[0-9a-f-]{36}\.png$/)

    const image = await request(app).get(`/api/products/${data.products.mouse.id}/image`)

    expect(image.status).toBe(200)
    expect(image.headers["content-type"]).toBe("image/png")
  })

  test("text file disguised as image → 400", async () => {
    const response = await request(app)
      .post(`/api/products/${data.products.mouse.id}/image`)
      .set(bearer(adminToken))
      .attach("image", Buffer.from("console.log('hi')"), { filename: "photo.png", contentType: "image/png" })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe("Invalid image content")
  })

  test("unsupported type → 400", async () => {
    const response = await request(app)
      .post(`/api/products/${data.products.mouse.id}/image`)
      .set(bearer(adminToken))
      .attach("image", Buffer.from("GIF89a"), { filename: "anim.gif", contentType: "image/gif" })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe("Unsupported file type")
  })

  test("image over 5 MB → 413", async () => {
    const oversized = Buffer.concat([PNG_IMAGE, Buffer.alloc(5 * 1024 * 1024)])
    const response = await request(app)
      .post(`/api/products/${data.products.mouse.id}/image`)
      .set(bearer(adminToken))
      .attach("image", oversized, { filename: "big.png", contentType: "image/png" })

    expect(response.status).toBe(413)
    expect(response.body.error).toBe("Image is too large")
  })

  test("upload by regular user → 403", async () => {
    const response = await request(app)
      .post(`/api/products/${data.products.mouse.id}/image`)
      .set(bearer(userToken))
      .attach("image", PNG_IMAGE, { filename: "photo.png", contentType: "image/png" })

    expect(response.status).toBe(403)
  })
})
