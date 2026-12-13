import { beforeEach, describe, expect, jest, test } from "@jest/globals"

import { calculateOrderTotal, createOrderService } from "../../backend/services/orderService.js"

describe("calculateOrderTotal", () => {
  test("sums price multiplied by quantity", () => {
    const total = calculateOrderTotal([
      { price: 10000, quantity: 2 },
      { price: 5000, quantity: 1 },
    ])

    expect(total).toBe(25000)
  })

  test("returns 0 for empty order", () => {
    expect(calculateOrderTotal([])).toBe(0)
  })
})

describe("orderService", () => {
  let db
  let service

  beforeEach(() => {
    db = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 3 }) },
      product: { findUnique: jest.fn(), findMany: jest.fn() },
      order: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
    }
    // Транзакция в тесте выполняет callback с тем же mock-клиентом.
    db.$transaction = jest.fn((callback) => callback(db))
    service = createOrderService({ db })
  })

  describe("create", () => {
    test("takes prices from database and returns order with total", async () => {
      db.product.findMany.mockResolvedValue([
        { id: 1, price: 15000, inStock: true },
        { id: 2, price: 8000, inStock: true },
      ])
      db.order.create.mockImplementation(async ({ data }) => ({
        id: 50,
        userId: data.userId,
        status: data.status,
        items: data.items.create,
      }))

      const order = await service.create(3, [
        { productId: 1, quantity: 2 },
        { productId: 2, quantity: 1 },
      ])

      expect(db.order.create).toHaveBeenCalledWith(expect.objectContaining({
        data: {
          userId: 3,
          status: "new",
          items: {
            create: [
              { productId: 1, quantity: 2, price: 15000 },
              { productId: 2, quantity: 1, price: 8000 },
            ],
          },
        },
      }))
      expect(order.total).toBe(38000)
    })

    test("rejects product that is out of stock with 400 and creates nothing", async () => {
      db.product.findMany.mockResolvedValue([{ id: 1, price: 15000, inStock: false }])

      await expect(service.create(3, [{ productId: 1, quantity: 1 }]))
        .rejects.toMatchObject({ message: "Product 1 is unavailable", statusCode: 400 })
      expect(db.order.create).not.toHaveBeenCalled()
    })

    test("rejects nonexistent product with 400", async () => {
      db.product.findMany.mockResolvedValue([])

      await expect(service.create(3, [{ productId: 404, quantity: 1 }]))
        .rejects.toMatchObject({ statusCode: 400 })
    })
  })

  describe("listAll", () => {
    test("returns 404 when filtering by unknown product", async () => {
      db.product.findUnique.mockResolvedValue(null)

      await expect(service.listAll({ productId: 999 })).rejects.toMatchObject({
        message: "Product not found",
        statusCode: 404,
      })
      expect(db.order.findMany).not.toHaveBeenCalled()
    })
  })

  describe("getOwn", () => {
    test("searches only among orders of the current user", async () => {
      db.order.findFirst.mockResolvedValue(null)

      await expect(service.getOwn(10, 3)).rejects.toMatchObject({ statusCode: 404 })
      expect(db.order.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 10, userId: 3 },
      }))
    })
  })

  describe("listForUser", () => {
    test("adds total to each order", async () => {
      db.order.findMany.mockResolvedValue([
        { id: 1, items: [{ price: 100, quantity: 3 }] },
        { id: 2, items: [] },
      ])

      const orders = await service.listForUser(3)

      expect(orders.map((order) => order.total)).toEqual([300, 0])
    })
  })
})
