import { beforeEach, describe, expect, jest, test } from "@jest/globals"

import { AppError } from "../../backend/errors/AppError.js"
import { buildProductFilter, createProductService } from "../../backend/services/productService.js"
import { prismaError } from "../helpers/prismaError.js"

const notebook = {
  id: 15,
  name: "Notebook",
  price: 420000,
  inStock: true,
  categoryId: 1,
  imageName: "0b8c2f9e-1c47-4a8e-9a77-5d2b1f6c3e10.png",
}

describe("productService", () => {
  let db
  let images
  let service

  beforeEach(() => {
    db = {
      product: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    }
    images = { remove: jest.fn().mockResolvedValue(undefined) }
    service = createProductService({ db, images })
  })

  describe("getById", () => {
    test("returns product found by id", async () => {
      db.product.findUnique.mockResolvedValue(notebook)

      await expect(service.getById(15)).resolves.toEqual(notebook)
      expect(db.product.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 15 } })
      )
    })

    test("throws 404 when product does not exist", async () => {
      db.product.findUnique.mockResolvedValue(null)

      await expect(service.getById(999)).rejects.toMatchObject({
        message: "Product not found",
        statusCode: 404,
      })
    })
  })

  describe("create", () => {
    test("sets defaults for optional fields", async () => {
      db.product.create.mockResolvedValue(notebook)

      await service.create({ name: "Notebook", price: 420000, categoryId: 1 })

      expect(db.product.create).toHaveBeenCalledWith(expect.objectContaining({
        data: { name: "Notebook", price: 420000, description: null, categoryId: 1, inStock: true },
      }))
    })

    test("turns unknown categoryId into 400", async () => {
      db.product.create.mockRejectedValue(prismaError("P2003"))

      const promise = service.create({ name: "Notebook", price: 1, categoryId: 777 })

      await expect(promise).rejects.toBeInstanceOf(AppError)
      await expect(promise).rejects.toMatchObject({ message: "Category not found", statusCode: 400 })
    })
  })

  describe("update", () => {
    test("throws 404 when Prisma reports missing record", async () => {
      db.product.update.mockRejectedValue(prismaError("P2025"))

      await expect(service.update(999, { price: 100 })).rejects.toMatchObject({ statusCode: 404 })
    })
  })

  describe("remove", () => {
    test("deletes product and its stored image", async () => {
      db.product.delete.mockResolvedValue(notebook)

      await expect(service.remove(15)).resolves.toEqual(notebook)
      expect(images.remove).toHaveBeenCalledWith(notebook.imageName)
    })

    test("refuses to delete product used in orders with 409", async () => {
      db.product.delete.mockRejectedValue(prismaError("P2003"))

      await expect(service.remove(15)).rejects.toMatchObject({
        message: "Product is used in orders",
        statusCode: 409,
      })
      expect(images.remove).not.toHaveBeenCalled()
    })

    test("passes unexpected database errors through unchanged", async () => {
      const failure = new Error("connection lost")

      db.product.delete.mockRejectedValue(failure)

      await expect(service.remove(15)).rejects.toBe(failure)
    })
  })
})

describe("buildProductFilter", () => {
  test("returns empty filter when no criteria given", () => {
    expect(buildProductFilter({})).toEqual({})
  })

  test("combines price range and availability", () => {
    expect(buildProductFilter({ inStock: true, minPrice: 1000, maxPrice: 5000 })).toEqual({
      inStock: true,
      price: { gte: 1000, lte: 5000 },
    })
  })

  test("escapes LIKE wildcards in category and search", () => {
    const where = buildProductFilter({ category: "100%_off", search: "a_b" })

    expect(where.category.name).toEqual({ equals: "100\\%\\_off", mode: "insensitive" })
    expect(where.name).toEqual({ contains: "a\\_b", mode: "insensitive" })
  })
})
