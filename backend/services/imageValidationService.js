import { open } from "node:fs/promises"

const SIGNATURE_LENGTH = 8

const pngSignature = Buffer.from([
  0x89, 0x50, 0x4e, 0x47,
  0x0d, 0x0a, 0x1a, 0x0a,
])

export async function detectImageType(filePath) {
  const file = await open(filePath, "r")
  const buffer = Buffer.alloc(SIGNATURE_LENGTH)
  let bytesRead

  try {
    ({ bytesRead } = await file.read(buffer, 0, SIGNATURE_LENGTH, 0))
  } finally {
    await file.close()
  }

  if (bytesRead < SIGNATURE_LENGTH) return null

  const isPng = buffer.equals(pngSignature)

  const isJpeg =
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff

  if (isPng) return "image/png"
  if (isJpeg) return "image/jpeg"

  return null
}
