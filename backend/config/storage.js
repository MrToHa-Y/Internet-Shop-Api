import { mkdirSync } from "node:fs"
import { fileURLToPath } from "node:url"

export const productImageDir = fileURLToPath(new URL("../../storage/product-images", import.meta.url))

mkdirSync(productImageDir, {
  recursive: true,
})
