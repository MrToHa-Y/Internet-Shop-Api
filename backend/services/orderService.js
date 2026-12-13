import { AppError } from "../errors/AppError.js"

const ORDER_INCLUDE = {
  user: {
    // user: true вернул бы и passwordHash, поэтому поля перечислены.
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      productId: "asc",
    },
  },
}

export function calculateOrderTotal(items) {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0)
}

function withTotal(order) {
  return {
    ...order,
    total: calculateOrderTotal(order.items),
  }
}

export function createOrderService({ db }) {
  async function getById(id) {
    const order = await db.order.findUnique({
      where: { id },
      include: ORDER_INCLUDE,
    })

    if (!order) {
      throw new AppError("Order not found", 404)
    }

    return withTotal(order)
  }

  return {
    async listAll({ productId } = {}) {
      if (productId !== undefined) {
        const product = await db.product.findUnique({
          where: { id: productId },
          select: { id: true },
        })

        if (!product) {
          throw new AppError("Product not found", 404)
        }
      }

      const orders = await db.order.findMany({
        where: productId !== undefined ? { items: { some: { productId } } } : {},
        include: ORDER_INCLUDE,
        orderBy: { id: "desc" },
      })

      return orders.map(withTotal)
    },

    getById,

    async getItems(id) {
      const order = await getById(id)

      return order.items.map((item) => ({
        id: item.product.id,
        name: item.product.name,
        quantity: item.quantity,
        price: item.price,
        lineTotal: item.quantity * item.price,
      }))
    },

    async listForUser(userId) {
      const orders = await db.order.findMany({
        where: { userId },
        include: ORDER_INCLUDE,
        orderBy: { id: "desc" },
      })

      return orders.map(withTotal)
    },

    async getOwn(orderId, userId) {
      const order = await db.order.findFirst({
        where: { id: orderId, userId },
        include: ORDER_INCLUDE,
      })

      if (!order) {
        throw new AppError("Order not found", 404)
      }

      return withTotal(order)
    },

    // Цену позиции берём из базы, а не из запроса клиента.
    async create(userId, items) {
      const order = await db.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: { id: true },
        })

        if (!user) {
          throw new AppError("User not found", 404)
        }

        const products = await tx.product.findMany({
          where: { id: { in: items.map((item) => item.productId) } },
          select: { id: true, price: true, inStock: true },
        })
        const byId = new Map(products.map((product) => [product.id, product]))

        const lines = items.map((item) => {
          const product = byId.get(item.productId)

          if (!product || !product.inStock) {
            throw new AppError(`Product ${item.productId} is unavailable`, 400)
          }

          return {
            productId: product.id,
            quantity: item.quantity,
            price: product.price,
          }
        })

        return tx.order.create({
          data: {
            userId,
            status: "new",
            items: { create: lines },
          },
          include: ORDER_INCLUDE,
        })
      })

      return withTotal(order)
    },
  }
}
