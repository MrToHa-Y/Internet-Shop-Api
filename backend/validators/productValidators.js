import { body } from "express-validator"

import { asInteger, idParamValidation, onlyKnownFields } from "./commonValidators.js"

const MAX_PRICE = 100000000
const MAX_DESCRIPTION_LENGTH = 2000

export const PRODUCT_FIELDS = ["name", "price", "description", "categoryId", "inStock"]

function nameRule(chain) {
  return chain
    .isString()
    .withMessage("name must be a string")
    .bail()
    .trim()
    .isLength({ min: 2, max: 150 })
    .withMessage("name length must be 2..150")
}

function priceRule(chain) {
  return asInteger(chain, { min: 1, max: MAX_PRICE }, "price must be a positive integer")
}

function categoryRule(chain) {
  return asInteger(chain, { min: 1 }, "categoryId must be a positive integer")
}

function inStockRule(chain) {
  return chain
    .isBoolean()
    .withMessage("inStock must be boolean")
    .toBoolean()
}

function descriptionRule(chain) {
  return chain
    .optional({ values: "null" })
    .isString()
    .withMessage("description must be a string or null")
    .bail()
    .isLength({ max: MAX_DESCRIPTION_LENGTH })
    .withMessage(`description must be at most ${MAX_DESCRIPTION_LENGTH} characters`)
}

export const productIdValidation = idParamValidation

export const createProductValidation = [
  nameRule(body("name")),
  priceRule(body("price")),
  categoryRule(body("categoryId")),
  inStockRule(body("inStock").optional()),
  descriptionRule(body("description")),
  onlyKnownFields(),
]

export const updateProductValidation = [
  ...idParamValidation,
  nameRule(body("name").optional()),
  priceRule(body("price").optional()),
  categoryRule(body("categoryId").optional()),
  inStockRule(body("inStock").optional()),
  descriptionRule(body("description")),
  onlyKnownFields(),
]
