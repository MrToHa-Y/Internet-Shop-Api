import {
  getAllCategories,
  findCategoryById,
  isCategoryNameTaken,
  addCategory,
  updateCategoryById,
  deleteCategoryById,
  pickCategoryFields,
  validateCategory,
} from "../services/categoryService.js"

export async function getCategories(req, res, next) {
  try {
    const categories = await getAllCategories()

    res.json(categories)
  } catch (error) {
    next(error)
  }
}

export async function getCategoryById(req, res, next) {
  try {
    const id = Number(req.params.id)
    const category = await findCategoryById(id)

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      })
    }

    res.json(category)
  } catch (error) {
    next(error)
  }
}

export async function createCategory(req, res, next) {
  try {
    const data = pickCategoryFields(req.body ?? {})
    const errors = validateCategory(data, true)

    if (errors.length > 0) {
      return res.status(400).json({
        message: "Validation failed",
        errors,
      })
    }

    if (await isCategoryNameTaken(data.name)) {
      return res.status(409).json({
        message: "Category already exists",
      })
    }

    const category = await addCategory(data)

    res.status(201).json(category)
  } catch (error) {
    next(error)
  }
}

export async function updateCategory(req, res, next) {
  try {
    const id = Number(req.params.id)

    if (!(await findCategoryById(id))) {
      return res.status(404).json({
        message: "Category not found",
      })
    }

    const changes = pickCategoryFields(req.body ?? {})

    if (Object.keys(changes).length === 0) {
      return res.status(400).json({
        message: "Request body must contain at least one of: name",
      })
    }

    const errors = validateCategory(changes, false)

    if (errors.length > 0) {
      return res.status(400).json({
        message: "Validation failed",
        errors,
      })
    }

    if (await isCategoryNameTaken(changes.name, id)) {
      return res.status(409).json({
        message: "Category already exists",
      })
    }

    const category = await updateCategoryById(id, changes)

    res.json(category)
  } catch (error) {
    next(error)
  }
}

export async function deleteCategory(req, res, next) {
  try {
    const id = Number(req.params.id)
    const category = await deleteCategoryById(id)

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      })
    }

    res.json(category)
  } catch (error) {
    next(error)
  }
}
