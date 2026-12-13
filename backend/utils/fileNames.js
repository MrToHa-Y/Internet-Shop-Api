import { randomUUID } from "node:crypto"

const IMAGE_FILENAME_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$/

export function createImageFilename(mimetype) {
  const extension = mimetype === "image/png"
    ? ".png"
    : ".jpg"

  return `${randomUUID()}${extension}`
}

export function isImageFilename(name) {
  return typeof name === "string" && IMAGE_FILENAME_PATTERN.test(name)
}
