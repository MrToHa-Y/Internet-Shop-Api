import { checkExact, param } from "express-validator"

import { MAX_ID } from "./idValidator.js"

export function asInteger(chain, { min = 1, max = MAX_ID }, message) {
  return chain
    .not()
    .isArray()
    .withMessage(message)
    .bail()
    .isInt({ min, max })
    .withMessage(message)
    .toInt()
}

export function onlyKnownFields(location = "body") {
  return checkExact([], {
    locations: [location],
    message: "Unknown field",
  })
}

export const idParamValidation = [
  asInteger(param("id"), { min: 1, max: MAX_ID }, "id must be a positive integer"),
]
