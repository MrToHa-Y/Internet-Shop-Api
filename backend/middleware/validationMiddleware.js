import { matchedData, validationResult } from "express-validator"

import { AppError } from "../errors/AppError.js"

function describeError(error) {
  if (error.type === "unknown_fields") {
    return {
      msg: error.msg,
      fields: error.fields.map((field) => ({
        path: field.path,
        location: field.location,
      })),
    }
  }

  return {
    msg: error.msg,
    path: error.path,
    location: error.location,
  }
}

export function validateRequest(req, res, next) {
  const result = validationResult(req)

  if (!result.isEmpty()) {
    return next(new AppError("Validation failed", 400, result.array().map(describeError)))
  }

  req.validated = matchedData(req, {
    includeOptionals: true,
  })

  next()
}

export function requireAnyField(fields) {
  return function (req, res, next) {
    if (fields.some((field) => req.validated[field] !== undefined)) {
      return next()
    }

    next(new AppError("Validation failed", 400, [
      {
        msg: `at least one of ${fields.join(", ")} is required`,
        location: "body",
      },
    ]))
  }
}
