import {
  getAllProducts,
  findProductById,
  addProduct,
  updateProductById,
  deleteProductById,
} from "../services/productService.js"
import { AppError } from "../errors/AppError.js"

function toNumber(value) {
  if (typeof value !== "string" || value.trim() === "") {
    return NaN
  }

  return Number(value)
}

export async function getProducts(req, res, next) {
  const { category, inStock, minPrice, maxPrice } = req.query
  const filters = {}

  if (category !== undefined) {
    filters.category = String(category)
  }

  if (inStock !== undefined) {
    if (inStock !== "true" && inStock !== "false") {
      return next(new AppError("inStock must be true or false", 400))
    }

    filters.inStock = inStock === "true"
  }

  if (minPrice !== undefined) {
    const min = toNumber(minPrice)

    if (!Number.isFinite(min)) {
      return next(new AppError("minPrice must be a number", 400))
    }

    filters.minPrice = min
  }

  if (maxPrice !== undefined) {
    const max = toNumber(maxPrice)

    if (!Number.isFinite(max)) {
      return next(new AppError("maxPrice must be a number", 400))
    }

    filters.maxPrice = max
  }

  try {
    const products = await getAllProducts(filters)

    res.json(products)
  } catch (error) {
    next(error)
  }
}

export async function getProductById(req, res, next) {
  try {
    const product = await findProductById(req.validated.id)

    if (!product) {
      return next(new AppError("Product not found", 404))
    }

    res.json(product)
  } catch (error) {
    next(error)
  }
}

export async function createProduct(req, res, next) {
  try {
    const product = await addProduct(req.validated)

    res.status(201).json(product)
  } catch (error) {
    next(error)
  }
}

export async function updateProduct(req, res, next) {
  try {
    const { id, ...changes } = req.validated
    const product = await updateProductById(id, changes)

    if (!product) {
      return next(new AppError("Product not found", 404))
    }

    res.json(product)
  } catch (error) {
    next(error)
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const product = await deleteProductById(req.validated.id)

    if (!product) {
      return next(new AppError("Product not found", 404))
    }

    res.json(product)
  } catch (error) {
    next(error)
  }
}

export async function getProductSettings(req, res, next) {
  try {
    const { id } = req.validated
    const product = await findProductById(id)

    if (!product) {
      return next(new AppError("Product not found", 404))
    }

    res.json({
      id,
      notify: req.query.notify === "true",
      changes: req.body ?? {},
    })
  } catch (error) {
    next(error)
  }
}

export function demoPutProducts(req, res) {
  res.status(200).json({
    message: "PUT route: full product replacement",
  })
}

export function demoPatchProducts(req, res) {
  res.status(200).json({
    message: "PATCH route: partial product update",
  })
}

export function demoDeleteProducts(req, res) {
  res.status(200).json({
    message: "DELETE route: product deletion",
  })
}
