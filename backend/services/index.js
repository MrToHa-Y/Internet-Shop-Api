// Точка сборки: здесь сервисы получают реальные зависимости (Prisma, argon2,
// файловое хранилище). Unit-тесты импортируют фабрики напрямую и передают mocks.
import { env } from "../config/env.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { productImageDir } from "../config/storage.js"
import { createAuthService } from "./authService.js"
import { createCategoryService } from "./categoryService.js"
import { createHealthService } from "./healthService.js"
import { createImageStorage } from "./imageStorage.js"
import { createOrderService } from "./orderService.js"
import * as passwordService from "./passwordService.js"
import { createProductImageService } from "./productImageService.js"
import { createProductService } from "./productService.js"
import { createTokenService } from "./tokenService.js"

const imageStorage = createImageStorage({ dir: productImageDir, logger })

export const tokenService = createTokenService(env.jwt)

export const authService = createAuthService({
  db: prisma,
  passwords: passwordService,
  tokens: tokenService,
})

export const productService = createProductService({ db: prisma, images: imageStorage })
export const productImageService = createProductImageService({ db: prisma, storage: imageStorage })
export const categoryService = createCategoryService({ db: prisma })
export const orderService = createOrderService({ db: prisma })
export const healthService = createHealthService({ db: prisma })
