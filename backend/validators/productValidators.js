import { body, query } from "express-validator"

import { asInteger, idParamValidation, onlyKnownFields } from "./commonValidators.js"

const MAX_PRICE = 100000000
const MAX_DESCRIPTION_LENGTH = 2000
const MAX_FILTER_LENGTH = 100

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
    .isBoolean({ strict: true })
    .withMessage("inStock must be boolean")
    .toBoolean(true)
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

function textFilter(name) {
  return query(name)
    .optional()
    .isString()
    .withMessage(`${name} must be a string`)
    .bail()
    .trim()
    .isLength({ min: 1, max: MAX_FILTER_LENGTH })
    .withMessage(`${name} length must be 1..${MAX_FILTER_LENGTH}`)
}

function priceFilter(name) {
  return asInteger(query(name).optional(), { min: 0, max: MAX_PRICE }, `${name} must be an integer 0..${MAX_PRICE}`)
}

export const productIdValidation = idParamValidation

export const productListValidation = [
  textFilter("category"),
  textFilter("search"),
  query("inStock")
    .optional()
    .isIn(["true", "false"])
    .withMessage("inStock must be true or false")
    .toBoolean(true),
  priceFilter("minPrice"),
  priceFilter("maxPrice"),
]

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
