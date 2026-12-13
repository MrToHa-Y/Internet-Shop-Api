import { AppError, PRISMA_ERRORS } from "../errors/AppError.js"
import { escapeLikePattern } from "../utils/likePattern.js"

const CATEGORY_FIELDS = {
  id: true,
  name: true,
  slug: true,
}

export function createCategoryService({ db }) {
  async function getById(id) {
    const category = await db.category.findUnique({
      where: { id },
      select: CATEGORY_FIELDS,
    })

    if (!category) {
      throw new AppError("Category not found", 404)
    }

    return category
  }

  // UNIQUE в таблице различает регистр, поэтому "accessories" проверяем отдельно.
  async function ensureNameIsFree(name, exceptId) {
    const sameName = await db.category.findFirst({
      where: {
        name: { equals: escapeLikePattern(name), mode: "insensitive" },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      select: { id: true },
    })

    if (sameName) {
      throw new AppError("Category already exists", 409)
    }
  }

  function toCategoryError(error) {
    if (error.code === PRISMA_ERRORS.UNIQUE) {
      return new AppError("Category already exists", 409)
    }

    if (error.code === PRISMA_ERRORS.NOT_FOUND) {
      return new AppError("Category not found", 404)
    }

    return error
  }

  return {
    list() {
      return db.category.findMany({
        select: CATEGORY_FIELDS,
        orderBy: { id: "asc" },
      })
    },

    getById,

    async create({ name }) {
      await ensureNameIsFree(name)

      try {
        return await db.category.create({
          data: { name },
          select: CATEGORY_FIELDS,
        })
      } catch (error) {
        throw toCategoryError(error)
      }
    },

    async update(id, { name }) {
      await getById(id)
      await ensureNameIsFree(name, id)

      try {
        return await db.category.update({
          where: { id },
          data: { name },
          select: CATEGORY_FIELDS,
        })
      } catch (error) {
        throw toCategoryError(error)
      }
    },

    async remove(id) {
      try {
        return await db.category.delete({
          where: { id },
          select: CATEGORY_FIELDS,
        })
      } catch (error) {
        if (error.code === PRISMA_ERRORS.FOREIGN_KEY) {
          throw new AppError("Category has products", 409)
        }

        throw toCategoryError(error)
      }
    },
  }
}
