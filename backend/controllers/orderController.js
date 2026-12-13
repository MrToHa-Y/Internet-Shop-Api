import { orderService } from "../services/index.js"

export async function getOrders(req, res) {
  res.json(await orderService.listAll(req.validated))
}

export async function getOrderById(req, res) {
  res.json(await orderService.getById(req.validated.id))
}

export async function getOrderItems(req, res) {
  res.json(await orderService.getItems(req.validated.id))
}

export async function getMyOrders(req, res) {
  res.json(await orderService.listForUser(req.user.id))
}

export async function getMyOrder(req, res) {
  res.json(await orderService.getOwn(req.validated.id, req.user.id))
}

export async function createOrder(req, res) {
  res.status(201).json(await orderService.create(req.user.id, req.validated.items))
}
