import { beforeEach, describe, expect, jest, test } from "@jest/globals"

import { createCategoryService } from "../../backend/services/categoryService.js"
import { prismaError } from "../helpers/prismaError.js"

describe("categoryService", () => {
  let db
  let service

  beforeEach(() => {
    db = {
      category: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    }
    service = createCategoryService({ db })
  })

  test("rejects name that differs only by case with 409", async () => {
    db.category.findFirst.mockResolvedValue({ id: 1 })

    await expect(service.create({ name: "accessories" })).rejects.toMatchObject({
      message: "Category already exists",
      statusCode: 409,
    })
    expect(db.category.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { name: { equals: "accessories", mode: "insensitive" } },
    }))
    expect(db.category.create).not.toHaveBeenCalled()
  })

  test("excludes the category itself when renaming", async () => {
    db.category.findUnique.mockResolvedValue({ id: 4, name: "Monitors" })
    db.category.findFirst.mockResolvedValue(null)
    db.category.update.mockResolvedValue({ id: 4, name: "MONITORS" })

    await expect(service.update(4, { name: "MONITORS" })).resolves.toEqual({ id: 4, name: "MONITORS" })
    expect(db.category.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { name: { equals: "MONITORS", mode: "insensitive" }, NOT: { id: 4 } },
    }))
  })

  test("returns 404 when updating missing category", async () => {
    db.category.findUnique.mockResolvedValue(null)

    await expect(service.update(99, { name: "New" })).rejects.toMatchObject({ statusCode: 404 })
  })

  test("refuses to delete category that has products with 409", async () => {
    db.category.delete.mockRejectedValue(prismaError("P2003"))

    await expect(service.remove(1)).rejects.toMatchObject({
      message: "Category has products",
      statusCode: 409,
    })
  })
})
