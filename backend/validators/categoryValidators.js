import { body } from "express-validator"

import { idParamValidation, onlyKnownFields } from "./commonValidators.js"

const MAX_NAME_LENGTH = 100

const nameRule = () => body("name")
  .isString()
  .withMessage("name must be a string")
  .bail()
  .trim()
  .isLength({ min: 1, max: MAX_NAME_LENGTH })
  .withMessage(`name length must be 1..${MAX_NAME_LENGTH}`)

export const createCategoryValidation = [
  nameRule(),
  onlyKnownFields(),
]

export const updateCategoryValidation = [
  ...idParamValidation,
  nameRule(),
  onlyKnownFields(),
]
