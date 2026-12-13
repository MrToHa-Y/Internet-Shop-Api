import { body } from "express-validator"

import { onlyKnownFields } from "./commonValidators.js"

const MAX_NAME_LENGTH = 100
const MAX_EMAIL_LENGTH = 150
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 128

function emailRule() {
  return body("email")
    .isString()
    .withMessage("email must be a string")
    .bail()
    .trim()
    .isLength({ max: MAX_EMAIL_LENGTH })
    .withMessage(`email must be at most ${MAX_EMAIL_LENGTH} characters`)
    .bail()
    .isEmail()
    .withMessage("email must be a valid email address")
}

export const registerValidation = [
  body("name")
    .isString()
    .withMessage("name must be a string")
    .bail()
    .trim()
    .isLength({ min: 1, max: MAX_NAME_LENGTH })
    .withMessage(`name length must be 1..${MAX_NAME_LENGTH}`),
  emailRule(),
  body("password")
    .isString()
    .withMessage("password must be a string")
    .bail()
    .isLength({ min: MIN_PASSWORD_LENGTH, max: MAX_PASSWORD_LENGTH })
    .withMessage(`password length must be ${MIN_PASSWORD_LENGTH}..${MAX_PASSWORD_LENGTH}`),
  onlyKnownFields(),
]

export const loginValidation = [
  emailRule(),
  body("password")
    .isString()
    .withMessage("password must be a string")
    .bail()
    .isLength({ min: 1, max: MAX_PASSWORD_LENGTH })
    .withMessage(`password length must be 1..${MAX_PASSWORD_LENGTH}`),
  onlyKnownFields(),
]
