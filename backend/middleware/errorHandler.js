import multer from "multer"

const ONLY_ONE_IMAGE = 'Only one file in field "image" is allowed'

const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE: [413, "Image is too large"],
  LIMIT_FILE_COUNT: [400, ONLY_ONE_IMAGE],
  LIMIT_UNEXPECTED_FILE: [400, ONLY_ONE_IMAGE],
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  if (error instanceof multer.MulterError) {
    console.error(`Upload error (${error.code}): ${req.method} ${req.originalUrl}`)

    const [status, message] = UPLOAD_ERRORS[error.code] ?? [400, "Upload failed"]

    return res.status(status).json({
      error: message,
    })
  }

  if (error.type) {
    console.error(`Request body error (${error.type}): ${req.method} ${req.originalUrl}`)
  } else {
    console.error(error)
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      error: "Request body too large",
    })
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON in request body",
    })
  }

  const status = error.statusCode ?? error.status ?? 500

  res.status(status).json({
    error: status < 500 ? error.message : "Internal server error",
  })
}
