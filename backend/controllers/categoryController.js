import { categoryService } from "../services/index.js"

export async function getCategories(req, res) {
  res.json(await categoryService.list())
}

export async function getCategoryById(req, res) {
  res.json(await categoryService.getById(req.validated.id))
}

export async function createCategory(req, res) {
  res.status(201).json(await categoryService.create(req.validated))
}

export async function updateCategory(req, res) {
  const { id, ...changes } = req.validated

  res.json(await categoryService.update(id, changes))
}

export async function deleteCategory(req, res) {
  res.json(await categoryService.remove(req.validated.id))
}
