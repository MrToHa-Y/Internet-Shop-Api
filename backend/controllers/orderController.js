import {
  getAllOrders,
  getOrderDetails,
  getOrderItems,
  findOrdersByProduct,
  findOrdersByUser,
  findOwnOrder,
  createOrder,
} from "../services/orderService.js"
import { findProductById } from "../services/productService.js"
import { AppError } from "../errors/AppError.js"

export async function getOrders(req, res, next) {
  try {
    if (req.query.productId === undefined) {
      const orders = await getAllOrders()

      return res.json(orders)
    }

    const productId = Number(req.query.productId)
    const product = await findProductById(productId)

    if (!product) {
      return next(new AppError("Product not found", 404))
    }

    const orders = await findOrdersByProduct(productId)

    res.json(orders)
  } catch (error) {
    next(error)
  }
}

export async function getOrderById(req, res, next) {
  try {
    const { id } = req.validated
    const order = await getOrderDetails(id)

    if (!order) {
      return next(new AppError("Order not found", 404))
    }

    res.json(order)
  } catch (error) {
    next(error)
  }
}

export async function createOrderController(req, res, next) {
  try {
    const order = await createOrder(req.user.id, req.validated.items)

    res.status(201).json(order)
  } catch (error) {
    next(error)
  }
}

export async function getMyOrders(req, res, next) {
  try {
    const orders = await findOrdersByUser(req.user.id)

    res.json(orders)
  } catch (error) {
    next(error)
  }
}

export async function getMyOrder(req, res, next) {
  try {
    const order = await findOwnOrder(req.validated.id, req.user.id)

    if (!order) {
      return res.status(404).json({
        error: "Order not found",
      })
    }

    res.json(order)
  } catch (error) {
    next(error)
  }
}

export async function getOrderItemsById(req, res, next) {
  try {
    const { id } = req.validated
    const items = await getOrderItems(id)

    if (!items) {
      return next(new AppError("Order not found", 404))
    }

    res.json(items)
  } catch (error) {
    next(error)
  }
}
