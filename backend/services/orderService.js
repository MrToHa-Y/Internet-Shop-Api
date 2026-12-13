import { prisma } from "../config/prisma.js"
import { AppError } from "../errors/AppError.js"
import { isPossibleId } from "../validators/idValidator.js"

const WITH_ITEMS = {
  items: {
    include: {
      product: true,
    },
  },
}

export async function getAllOrders() {
  return prisma.order.findMany({
    include: WITH_ITEMS,
    orderBy: {
      id: "asc",
    },
  })
}

export async function findOrderById(id) {
  if (!isPossibleId(id)) {
    return null
  }

  return prisma.order.findUnique({
    where: {
      id,
    },
    include: {
      user: {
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
          product: {
            name: "asc",
          },
        },
      },
    },
  })
}

export async function getOrderDetails(id) {
  const order = await findOrderById(id)

  if (!order) {
    return null
  }

  return withTotal(order)
}

function withTotal(order) {
  const total = order.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  )

  return {
    ...order,
    total,
  }
}

const OWN_ORDER_ITEMS = {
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

export async function findOrdersByUser(userId) {
  const orders = await prisma.order.findMany({
    where: { userId },
    include: OWN_ORDER_ITEMS,
    orderBy: {
      id: "desc",
    },
  })

  return orders.map(withTotal)
}

export async function findOwnOrder(orderId, userId) {
  if (!isPossibleId(orderId)) {
    return null
  }

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      userId,
    },
    include: OWN_ORDER_ITEMS,
  })

  return order ? withTotal(order) : null
}

export async function createOrder(userId, items) {
  const order = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
    })

    if (!user) {
      throw new AppError("User not found", 404)
    }

    const order = await tx.order.create({
      data: {
        userId,
        status: "new",
      },
    })

    for (const item of items) {
      const product = await tx.product.findUnique({
        where: { id: item.productId },
      })

      if (!product || !product.inStock) {
        throw new AppError(`Product ${item.productId} is unavailable`, 400)
      }

      await tx.orderItem.create({
        data: {
          orderId: order.id,
          productId: product.id,
          quantity: item.quantity,
          price: product.price,
        },
      })
    }

    return tx.order.findUnique({
      where: { id: order.id },
      include: {
        // user: true вернул бы и passwordHash, поэтому поля перечислены.
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        items: {
          include: {
            product: true,
          },
          orderBy: {
            productId: "asc",
          },
        },
      },
    })
  })

  return withTotal(order)
}

export async function getOrderItems(id) {
  const order = await findOrderById(id)

  if (!order) {
    return null
  }

  return order.items.map((item) => ({
    id: item.product.id,
    name: item.product.name,
    quantity: item.quantity,
    price: item.price,
    lineTotal: item.quantity * item.price,
  }))
}

export async function findOrdersByProduct(productId) {
  return prisma.order.findMany({
    where: {
      items: {
        some: {
          productId,
        },
      },
    },
    include: WITH_ITEMS,
    orderBy: {
      id: "asc",
    },
  })
}
