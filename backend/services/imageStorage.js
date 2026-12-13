import { unlink } from "node:fs/promises"
import { join } from "node:path"

import { AppError } from "../errors/AppError.js"
import { isImageFilename } from "../utils/fileNames.js"

export function createImageStorage({ dir, logger }) {
  async function removeFile(filePath) {
    try {
      await unlink(filePath)
    } catch (error) {
      if (error.code !== "ENOENT") {
        logger.warn({ code: error.code }, "Could not remove file")
      }
    }
  }

  return {
    removeFile,

    // В базе хранится только имя, созданное сервером; другое имя означает
    // повреждённые данные, и путь за пределами каталога не строим.
    pathFor(imageName) {
      if (!isImageFilename(imageName)) {
        throw new AppError("Stored image name is invalid", 500)
      }

      return join(dir, imageName)
    },

    async remove(imageName) {
      if (isImageFilename(imageName)) {
        await removeFile(join(dir, imageName))
      }
    },
  }
}
