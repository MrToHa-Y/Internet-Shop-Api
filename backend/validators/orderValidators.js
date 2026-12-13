import { body, query } from "express-validator"

import { asInteger, onlyKnownFields } from "./commonValidators.js"

const ITEM_FIELDS = ["productId", "quantity"]

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function checkItems(items) {
  items.forEach((item, index) => {
    if (!isPlainObject(item)) {
      throw new Error(`items[${index}] must be an object`)
    }

    const unknown = Object.keys(item).filter((key) => !ITEM_FIELDS.includes(key))

    if (unknown.length > 0) {
      throw new Error(`items[${index}] has unknown field: ${unknown.join(", ")}`)
    }
  })

  const productIds = items.map((item) => Number(item.productId))

  if (new Set(productIds).size !== productIds.length) {
    throw new Error("items must not repeat productId")
  }

  return true
}

export const createOrderValidation = [
  body("items")
    .isArray({ min: 1, max: 50 })
    .withMessage("items must contain 1..50 positions")
    .bail()
    .custom(checkItems),
  asInteger(body("items.*.productId"), { min: 1 }, "productId must be positive integer"),
  asInteger(body("items.*.quantity"), { min: 1, max: 100 }, "quantity must be 1..100"),
  onlyKnownFields(),
]

export const orderListValidation = [
  asInteger(query("productId").optional(), { min: 1 }, "productId must be positive integer"),
]
