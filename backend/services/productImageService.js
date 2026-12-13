import { AppError, PRISMA_ERRORS } from "../errors/AppError.js"
import { detectImageType } from "./imageValidationService.js"

const IMAGE_FIELDS = {
  id: true,
  imageName: true,
  imageMime: true,
  imageSize: true,
}

const NO_IMAGE = {
  imageName: null,
  imageMime: null,
  imageSize: null,
}

export function createProductImageService({ db, storage }) {
  async function findImageFields(productId) {
    const product = await db.product.findUnique({
      where: { id: productId },
      select: IMAGE_FIELDS,
    })

    if (!product) {
      throw new AppError("Product not found", 404)
    }

    return product
  }

  return {
    // Тип файла проверяем по сигнатуре содержимого: Content-Type задаёт клиент.
    async save(productId, file) {
      try {
        const detectedType = await detectImageType(file.path)

        if (!detectedType) {
          throw new AppError("Invalid image content", 400)
        }

        if (detectedType !== file.mimetype) {
          throw new AppError("Image content does not match its type", 400)
        }

        const previous = await findImageFields(productId)

        const product = await db.product.update({
          where: { id: productId },
          data: {
            imageName: file.filename,
            imageMime: detectedType,
            imageSize: file.size,
          },
          select: IMAGE_FIELDS,
        })

        if (previous.imageName && previous.imageName !== file.filename) {
          await storage.remove(previous.imageName)
        }

        return product
      } catch (error) {
        await storage.removeFile(file.path)

        if (error.code === PRISMA_ERRORS.NOT_FOUND) {
          throw new AppError("Product not found", 404)
        }

        throw error
      }
    },

    async find(productId) {
      const product = await findImageFields(productId)

      if (!product.imageName || !product.imageMime) {
        throw new AppError("Image not found", 404)
      }

      return {
        path: storage.pathFor(product.imageName),
        mime: product.imageMime,
      }
    },

    async remove(productId) {
      const product = await findImageFields(productId)

      if (!product.imageName) {
        throw new AppError("Image not found", 404)
      }

      const updated = await db.product.update({
        where: { id: productId },
        data: NO_IMAGE,
        select: IMAGE_FIELDS,
      })

      await storage.remove(product.imageName)

      return updated
    },
  }
}
