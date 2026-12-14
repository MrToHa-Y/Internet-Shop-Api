// Наполняет базу справочными данными и учётными записями. Повторный запуск
// безопасен: существующие записи не дублируются, пароли не перезаписываются.
import "dotenv/config"

import { createPrismaClient } from "../backend/config/prismaClient.js"
import { hash } from "../backend/services/passwordService.js"

const isProduction = process.env.NODE_ENV === "production"
const prisma = createPrismaClient(process.env.DATABASE_URL)

const CATEGORIES = [
  { name: "Ноутбуки", slug: "laptops" },
  { name: "Аксессуары", slug: "accessories" },
  { name: "Мониторы", slug: "monitors" },
]

const PRODUCTS = [
  { name: "Laptop Pro", price: 420000, category: "laptops", description: "14 дюймов, 16 ГБ ОЗУ, SSD 512 ГБ" },
  { name: "Laptop Air", price: 310000, category: "laptops", description: "Лёгкий ноутбук для учёбы, 13 дюймов" },
  { name: "Wireless Mouse", price: 12000, category: "accessories", description: "Беспроводная мышь, 2.4 ГГц" },
  { name: "Mechanical Keyboard", price: 38000, category: "accessories", description: "Механическая клавиатура с подсветкой" },
  { name: "USB-C Hub", price: 15500, category: "accessories", description: "7 портов: HDMI, USB 3.0, кардридер" },
  { name: "Monitor 27 QHD", price: 145000, category: "monitors", description: "27 дюймов, 2560×1440, IPS" },
  { name: "Monitor 24 FHD", price: 79000, category: "monitors", description: "24 дюйма, 1920×1080", inStock: false },
]

function seedAccount(role, defaults) {
  const prefix = `SEED_${role.toUpperCase()}`
  // Как при входе (authService.normalizeEmail): без пробелов и в нижнем регистре.
  const email = (process.env[`${prefix}_EMAIL`] ?? defaults.email).trim().toLowerCase()
  const password = process.env[`${prefix}_PASSWORD`]

  // В production учебный пароль по умолчанию недопустим.
  if (!password && isProduction) {
    return null
  }

  return { name: defaults.name, email, password: password ?? defaults.password, role }
}

async function seedCategories() {
  const bySlug = {}

  // slug — постоянный идентификатор категории; название администратор может сменить.
  for (const { name, slug } of CATEGORIES) {
    const category = await prisma.category.upsert({
      where: { slug },
      update: {},
      create: { name, slug },
    })

    bySlug[slug] = category
  }

  return bySlug
}

async function seedProducts(categories) {
  for (const { category, inStock = true, ...product } of PRODUCTS) {
    const existing = await prisma.product.findFirst({ where: { name: product.name } })

    if (!existing) {
      await prisma.product.create({
        data: { ...product, inStock, categoryId: categories[category].id },
      })
    }
  }
}

async function seedUser(account) {
  const existing = await prisma.user.findUnique({ where: { email: account.email } })

  if (existing) {
    if (existing.role !== account.role) {
      await prisma.user.update({ where: { id: existing.id }, data: { role: account.role } })
    }

    return "kept"
  }

  await prisma.user.create({
    data: {
      name: account.name,
      email: account.email,
      role: account.role,
      passwordHash: await hash(account.password),
    },
  })

  return "created"
}

async function main() {
  const categories = await seedCategories()

  await seedProducts(categories)

  const accounts = [
    seedAccount("admin", { name: "Администратор", email: "admin@example.com", password: "AdminExample123!" }),
    seedAccount("user", { name: "Покупатель", email: "user1@example.com", password: "Example123!" }),
  ]

  for (const account of accounts.filter(Boolean)) {
    console.log(`Seed ${account.role} ${account.email}: ${await seedUser(account)}`)
  }

  if (accounts.some((account) => account === null)) {
    console.log("Seed: accounts without SEED_*_PASSWORD were skipped in production")
  }

  console.log(`Seed: ${CATEGORIES.length} categories, ${PRODUCTS.length} products checked`)
}

try {
  await main()
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
