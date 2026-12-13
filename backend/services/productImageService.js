import { unlink } from "node:fs/promises"
import { join } from "node:path"

import { prisma } from "../config/prisma.js"
import { productImageDir } from "../config/storage.js"
import { AppError } from "../errors/AppError.js"
import { isImageFilename } from "../utils/fileNames.js"
import { detectImageType } from "./imageValidationService.js"

const RECORD_NOT_FOUND_ERROR = "P2025"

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

function storedImagePath(imageName) {
  if (!isImageFilename(imageName)) {
    throw new AppError("Stored image name is invalid", 500)
  }

  return join(productImageDir, imageName)
}

async function removeFile(filePath) {
  try {
    await unlink(filePath)
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error(`Could not remove file: ${error.code}`)
    }
  }
}

export async function removeStoredImage(imageName) {
  if (isImageFilename(imageName)) {
    await removeFile(join(productImageDir, imageName))
  }
}

async function findImageFields(productId) {
  const product = await prisma.product.findUnique({
    where: {
      id: productId,
    },
    select: IMAGE_FIELDS,
  })

  if (!product) {
    throw new AppError("Product not found", 404)
  }

  return product
}

export async function saveProductImage(productId, file) {
  try {
    const detectedType = await detectImageType(file.path)

    if (!detectedType) {
      throw new AppError("Invalid image content", 400)
    }

    if (detectedType !== file.mimetype) {
      throw new AppError("Image content does not match its type", 400)
    }

    const previous = await findImageFields(productId)

    const product = await prisma.product.update({
      where: {
        id: productId,
      },
      data: {
        imageName: file.filename,
        imageMime: detectedType,
        imageSize: file.size,
      },
      select: IMAGE_FIELDS,
    })

    if (previous.imageName && previous.imageName !== file.filename) {
      await removeStoredImage(previous.imageName)
    }

    return product
  } catch (error) {
    await removeFile(file.path)

    if (error.code === RECORD_NOT_FOUND_ERROR) {
      throw new AppError("Product not found", 404)
    }

    throw error
  }
}

export async function findProductImage(productId) {
  const product = await findImageFields(productId)

  if (!product.imageName || !product.imageMime) {
    throw new AppError("Image not found", 404)
  }

  return {
    path: storedImagePath(product.imageName),
    mime: product.imageMime,
  }
}

export async function deleteProductImage(productId) {
  const product = await findImageFields(productId)

  if (!product.imageName) {
    throw new AppError("Image not found", 404)
  }

  const updated = await prisma.product.update({
    where: {
      id: productId,
    },
    data: NO_IMAGE,
    select: IMAGE_FIELDS,
  })

  await removeStoredImage(product.imageName)

  return updated
}
