import { AppError, PRISMA_ERRORS } from "../errors/AppError.js"
import { escapeLikePattern } from "../utils/likePattern.js"

export const PRODUCT_FIELDS = {
  id: true,
  name: true,
  price: true,
  description: true,
  inStock: true,
  categoryId: true,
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

export function buildProductFilter({ category, search, inStock, minPrice, maxPrice } = {}) {
  const where = {}

  if (category !== undefined) {
    where.category = {
      name: {
        equals: escapeLikePattern(category),
        mode: "insensitive",
      },
    }
  }

  if (search !== undefined) {
    where.name = {
      contains: escapeLikePattern(search),
      mode: "insensitive",
    }
  }

  if (inStock !== undefined) {
    where.inStock = inStock
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {
      ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
    }
  }

  return where
}

function toProductError(error) {
  if (error.code === PRISMA_ERRORS.NOT_FOUND) {
    return new AppError("Product not found", 404)
  }

  // Несуществующий categoryId отклоняет внешний ключ: это ошибка клиента.
  if (error.code === PRISMA_ERRORS.FOREIGN_KEY) {
    return new AppError("Category not found", 400)
  }

  return error
}

export function createProductService({ db, images }) {
  return {
    list(filters) {
      return db.product.findMany({
        where: buildProductFilter(filters),
        select: PRODUCT_FIELDS,
        orderBy: { id: "asc" },
      })
    },

    async getById(id) {
      const product = await db.product.findUnique({
        where: { id },
        select: PRODUCT_FIELDS,
      })

      if (!product) {
        throw new AppError("Product not found", 404)
      }

      return product
    },

    async create({ name, price, description, categoryId, inStock }) {
      try {
        return await db.product.create({
          data: {
            name,
            price,
            description: description ?? null,
            categoryId,
            inStock: inStock ?? true,
          },
          select: PRODUCT_FIELDS,
        })
      } catch (error) {
        throw toProductError(error)
      }
    },

    async update(id, changes) {
      try {
        return await db.product.update({
          where: { id },
          data: changes,
          select: PRODUCT_FIELDS,
        })
      } catch (error) {
        throw toProductError(error)
      }
    },

    async remove(id) {
      let deleted

      try {
        deleted = await db.product.delete({
          where: { id },
          select: PRODUCT_FIELDS,
        })
      } catch (error) {
        // Внешний ключ не даёт удалить товар, который уже есть в заказах.
        if (error.code === PRISMA_ERRORS.FOREIGN_KEY) {
          throw new AppError("Product is used in orders", 409)
        }

        throw toProductError(error)
      }

      await images.remove(deleted.imageName)

      return deleted
    },
  }
}
