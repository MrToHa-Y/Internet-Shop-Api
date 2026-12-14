// Наполняет базу справочными данными и учётными записями. Повторный запуск
// безопасен: существующие записи не дублируются, пароли не перезаписываются.
import "dotenv/config"

import { access, copyFile, mkdir, stat } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { createPrismaClient } from "../backend/config/prismaClient.js"
import { hash } from "../backend/services/passwordService.js"

const isProduction = process.env.NODE_ENV === "production"
const prisma = createPrismaClient(process.env.DATABASE_URL)

const CATEGORIES = [
  { name: "Ноутбуки", slug: "laptops" },
  { name: "Аксессуары", slug: "accessories" },
  { name: "Мониторы", slug: "monitors" },
]

// image — файл в prisma/seed-images; в каталоге изображений он хранится под
// постоянным именем seedImageName(n), так как API принимает только имена-UUID.
const PRODUCTS = [
  { name: "Laptop Pro", price: 420000, category: "laptops", description: "14 дюймов, 16 ГБ ОЗУ, SSD 512 ГБ", image: "01-laptop-pro.jpg" },
  { name: "Laptop Air", price: 310000, category: "laptops", description: "Лёгкий ноутбук для учёбы, 13 дюймов", image: "02-laptop-air.jpg" },
  { name: "Wireless Mouse", price: 12000, category: "accessories", description: "Беспроводная мышь, 2.4 ГГц", image: "03-wireless-mouse.jpg" },
  { name: "Mechanical Keyboard", price: 38000, category: "accessories", description: "Механическая клавиатура с подсветкой", image: "04-mechanical-keyboard.jpg" },
  { name: "USB-C Hub", price: 15500, category: "accessories", description: "7 портов: HDMI, USB 3.0, кардридер", image: "05-usb-c-hub.jpg" },
  { name: "Monitor 27 QHD", price: 145000, category: "monitors", description: "27 дюймов, 2560×1440, IPS", image: "06-monitor-27-qhd.jpg" },
  { name: "Monitor 24 FHD", price: 79000, category: "monitors", description: "24 дюйма, 1920×1080", inStock: false, image: "07-monitor-24-fhd.jpg" },
]

const SEED_IMAGE_DIR = fileURLToPath(new URL("./seed-images", import.meta.url))
// Тот же каталог, что в backend/config/env.js.
const UPLOAD_DIR = process.env.UPLOAD_DIR?.trim() || fileURLToPath(new URL("../storage/product-images", import.meta.url))

const seedImageName = (n) => `5eed0000-0000-4000-8000-${String(n).padStart(12, "0")}.jpg`

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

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
  let images = 0

  for (const [index, { category, inStock = true, image, ...product }] of PRODUCTS.entries()) {
    const existing = await prisma.product.findFirst({ where: { name: product.name } })
      ?? await prisma.product.create({ data: { ...product, inStock, categoryId: categories[category].id } })

    if (await seedProductImage(existing, image, seedImageName(index + 1))) images += 1
  }

  return images
}

// Изображение из seed ставится товару без своего изображения. Фото, загруженное
// администратором, не трогаем. Пропавший файл (временный диск Render) копируется заново.
async function seedProductImage(product, image, imageName) {
  if (product.imageName && product.imageName !== imageName) return false

  const source = join(SEED_IMAGE_DIR, image)
  const target = join(UPLOAD_DIR, imageName)

  await mkdir(UPLOAD_DIR, { recursive: true })
  if (!(await exists(target))) await copyFile(source, target)

  if (!product.imageName) {
    const { size } = await stat(source)
    await prisma.product.update({
      where: { id: product.id },
      data: { imageName, imageMime: "image/jpeg", imageSize: size },
    })
  }

  return true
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

  const images = await seedProducts(categories)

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

  console.log(`Seed: ${CATEGORIES.length} categories, ${PRODUCTS.length} products checked, ${images} seed images in place`)
}

try {
  await main()
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
