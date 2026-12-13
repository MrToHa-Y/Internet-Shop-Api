import { AppError } from "../errors/AppError.js"
import {
  saveProductImage,
  findProductImage,
  deleteProductImage,
} from "../services/productImageService.js"

export async function uploadProductImageController(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: "Image file is required",
      })
    }

    const product = await saveProductImage(req.validated.id, req.file)

    res.status(201).json({
      id: product.id,
      imageName: product.imageName,
      imageMime: product.imageMime,
      imageSize: product.imageSize,
    })
  } catch (error) {
    next(error)
  }
}

export async function getProductImage(req, res, next) {
  try {
    const image = await findProductImage(req.validated.id)

    res.set({
      "Cache-Control": "no-cache",
      "Cross-Origin-Resource-Policy": "same-site",
    })
    res.type(image.mime)
    res.sendFile(image.path, (error) => {
      if (!error) return

      next(error.status === 404 || error.code === "ENOENT" ? new AppError("Image not found", 404) : error)
    })
  } catch (error) {
    next(error)
  }
}

export async function deleteProductImageController(req, res, next) {
  try {
    const product = await deleteProductImage(req.validated.id)

    res.json(product)
  } catch (error) {
    next(error)
  }
}
