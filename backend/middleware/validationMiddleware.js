import { matchedData, validationResult } from "express-validator"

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
    return res.status(400).json({
      error: "Validation failed",
      details: result.array().map(describeError),
    })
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

    res.status(400).json({
      error: "Validation failed",
      details: [
        {
          msg: `at least one of ${fields.join(", ")} is required`,
          location: "body",
        },
      ],
    })
  }
}
