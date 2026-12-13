import { AppError } from "../errors/AppError.js"
import { productImageService } from "../services/index.js"

export async function uploadProductImage(req, res) {
  if (!req.file) {
    throw new AppError("Image file is required", 400)
  }

  res.status(201).json(await productImageService.save(req.validated.id, req.file))
}

export async function getProductImage(req, res, next) {
  const image = await productImageService.find(req.validated.id)

  res.set({
    "Cache-Control": "no-cache",
    "Cross-Origin-Resource-Policy": "same-site",
  })
  res.type(image.mime)
  res.sendFile(image.path, (error) => {
    if (!error) return

    next(error.status === 404 || error.code === "ENOENT" ? new AppError("Image not found", 404) : error)
  })
}

export async function deleteProductImage(req, res) {
  res.json(await productImageService.remove(req.validated.id))
}
