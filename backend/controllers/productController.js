import { productService } from "../services/index.js"

export async function getProducts(req, res) {
  res.json(await productService.list(req.validated))
}

export async function getProductById(req, res) {
  res.json(await productService.getById(req.validated.id))
}

export async function createProduct(req, res) {
  res.status(201).json(await productService.create(req.validated))
}

export async function updateProduct(req, res) {
  const { id, ...changes } = req.validated

  res.json(await productService.update(id, changes))
}

export async function deleteProduct(req, res) {
  res.json(await productService.remove(req.validated.id))
}
