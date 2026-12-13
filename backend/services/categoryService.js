import { pool } from "../config/db.js"
import { AppError } from "../errors/AppError.js"
import { isPossibleId } from "../validators/idValidator.js"

const CATEGORY_FIELDS = ["name"]

const MAX_NAME_LENGTH = 100

const PRODUCT_CATEGORY_FOREIGN_KEY = "products_category_id_fkey"

export function pickCategoryFields(source) {
  const picked = {}

  for (const field of CATEGORY_FIELDS) {
    if (Object.hasOwn(source, field)) {
      picked[field] = source[field]
    }
  }

  return picked
}

export function validateCategory(data, requireAll) {
  const errors = []

  if (requireAll || Object.hasOwn(data, "name")) {
    if (typeof data.name !== "string" || data.name.trim() === "") {
      errors.push("name must be a non-empty string")
    } else if (data.name.trim().length > MAX_NAME_LENGTH) {
      errors.push(`name must be at most ${MAX_NAME_LENGTH} characters`)
    }
  }

  return errors
}

export async function getAllCategories() {
  const result = await pool.query(
    `SELECT id, name
     FROM categories
     ORDER BY id`
  )

  return result.rows
}

export async function findCategoryById(id) {
  if (!isPossibleId(id)) {
    return undefined
  }

  const result = await pool.query(
    `SELECT id, name
     FROM categories
     WHERE id = $1`,
    [id]
  )

  return result.rows[0]
}

// UNIQUE в таблице различает регистр, поэтому "accessories" проверяем отдельно.
export async function isCategoryNameTaken(name, exceptId = null) {
  const result = await pool.query(
    `SELECT 1
     FROM categories
     WHERE LOWER(name) = LOWER($1)
       AND id IS DISTINCT FROM $2`,
    [name.trim(), exceptId]
  )

  return result.rowCount > 0
}

export async function addCategory(data) {
  const result = await pool.query(
    `INSERT INTO categories (name)
     VALUES ($1)
     RETURNING id, name`,
    [data.name.trim()]
  )

  return result.rows[0]
}

export async function updateCategoryById(id, changes) {
  if (!isPossibleId(id)) {
    return undefined
  }

  const result = await pool.query(
    `UPDATE categories
     SET name = $1
     WHERE id = $2
     RETURNING id, name`,
    [changes.name.trim(), id]
  )

  return result.rows[0]
}

export async function deleteCategoryById(id) {
  if (!isPossibleId(id)) {
    return undefined
  }

  try {
    const result = await pool.query(
      `DELETE FROM categories
       WHERE id = $1
       RETURNING id, name`,
      [id]
    )

    return result.rows[0]
  } catch (error) {
    // Внешний ключ не даёт удалить категорию, пока в ней есть товары.
    if (error.constraint === PRODUCT_CATEGORY_FOREIGN_KEY) {
      throw new AppError("Category has products", 409)
    }

    throw error
  }
}
