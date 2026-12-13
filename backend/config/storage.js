import { mkdirSync } from "node:fs"

import { env } from "./env.js"

export const productImageDir = env.uploadDir

mkdirSync(productImageDir, {
  recursive: true,
})
