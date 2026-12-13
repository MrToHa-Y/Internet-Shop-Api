import multer from "multer"

import { productImageDir } from "../config/storage.js"
import { AppError } from "../errors/AppError.js"
import { createImageFilename } from "../utils/fileNames.js"

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
])

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, productImageDir)
  },

  // Имя файла генерирует сервер: исходное имя клиента не используется.
  filename(req, file, callback) {
    callback(null, createImageFilename(file.mimetype))
  },
})

function fileFilter(req, file, callback) {
  if (!allowedMimeTypes.has(file.mimetype)) {
    return callback(new AppError("Unsupported file type", 400))
  }

  callback(null, true)
}

const receiveImageField = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
    fields: 5,
  },
}).single("image")

export function receiveProductImage(req, res, next) {
  receiveImageField(req, res, (error) => {
    if (error && !(error instanceof multer.MulterError) && !(error instanceof AppError) && !error.errno) {
      req.log.warn({ reason: error.message }, "Malformed multipart body")

      return next(new AppError("Malformed multipart/form-data body", 400))
    }

    next(error)
  })
}
