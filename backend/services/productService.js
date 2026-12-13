import { prisma } from "../config/prisma.js"
import { AppError } from "../errors/AppError.js"
import { isPossibleId } from "../validators/idValidator.js"
import { removeStoredImage } from "./productImageService.js"

const WITH_CATEGORY = {
  category: true,
}
const PRODUCT_LIST_FIELDS = {
  id: true,
  name: true,
  price: true,
  description: true,
  inStock: true,
  imageName: true,
  imageMime: true,
  imageSize: true,
  category: {
    select: {
      id: true,
      name: true,
    },
  },
}

const FOREIGN_KEY_ERROR = "P2003"
const RECORD_NOT_FOUND_ERROR = "P2025"

// Границы типа INTEGER: Prisma не примет в фильтре цены значение вне их.
const MIN_INT = -2147483648
const MAX_INT = 2147483647

// Несуществующий categoryId отклоняет внешний ключ. Клиент должен получить
// 400 с понятным сообщением, а не 500.
function toProductError(error) {
  if (error.code === FOREIGN_KEY_ERROR) {
    return new AppError("Category not found", 400)
  }

  return error
}

function toIntBound(value) {
  return Math.min(Math.max(value, MIN_INT), MAX_INT)
}

// Поиск без учёта регистра Prisma выполняет через ILIKE, где % и _ —
// шаблоны. Экранируем их, чтобы ?category=% не вернул все товары.
function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, "\\$&")
}

export async function getAllProducts(filters = {}) {
  const { category, inStock, minPrice, maxPrice } = filters
  const where = {}

  if (category !== undefined) {
    where.category = {
      name: {
        equals: escapeLikePattern(category),
        mode: "insensitive",
      },
    }
  }

  if (inStock !== undefined) {
    where.inStock = inStock
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {}
  }

  if (minPrice !== undefined) {
    where.price.gte = toIntBound(Math.ceil(minPrice))
  }

  if (maxPrice !== undefined) {
    where.price.lte = toIntBound(Math.floor(maxPrice))
  }

  return prisma.product.findMany({
    where,
    select: PRODUCT_LIST_FIELDS,
    orderBy: {
      id: "asc",
    },
  })
}

export async function findProductById(id) {
  if (!isPossibleId(id)) {
    return null
  }

  return prisma.product.findUnique({
    where: {
      id,
    },
    include: WITH_CATEGORY,
  })
}

export async function addProduct(data) {
  try {
    return await prisma.product.create({
      data: {
        name: data.name,
        price: data.price,
        description: data.description ?? null,
        categoryId: data.categoryId,
        inStock: data.inStock,
      },
      include: WITH_CATEGORY,
    })
  } catch (error) {
    throw toProductError(error)
  }
}

export async function updateProductById(id, changes) {
  const existing = await findProductById(id)

  if (!existing) {
    return null
  }

  try {
    return await prisma.product.update({
      where: {
        id,
      },
      data: changes,
      include: WITH_CATEGORY,
    })
  } catch (error) {
    // Товар могли удалить между проверкой и изменением.
    if (error.code === RECORD_NOT_FOUND_ERROR) {
      return null
    }

    throw toProductError(error)
  }
}

export async function deleteProductById(id) {
  const existing = await findProductById(id)

  if (!existing) {
    return null
  }

  let deleted

  try {
    deleted = await prisma.product.delete({
      where: {
        id,
      },
      include: WITH_CATEGORY,
    })
  } catch (error) {
    if (error.code === RECORD_NOT_FOUND_ERROR) {
      return null
    }

    // Внешний ключ не даёт удалить товар, который уже есть в заказах.
    if (error.code === FOREIGN_KEY_ERROR) {
      throw new AppError("Product is used in orders", 409)
    }

    throw error
  }

  await removeStoredImage(deleted.imageName)

  return deleted
}
