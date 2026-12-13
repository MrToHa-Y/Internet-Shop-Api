import { prisma } from "../../backend/config/prisma.js"
import { hash } from "../../backend/services/passwordService.js"

// Тесты удаляют все данные, поэтому работать разрешено только с тестовой базой.
const databaseName = new URL(process.env.DATABASE_URL).pathname.slice(1)

if (!databaseName.includes("test")) {
  throw new Error(`Integration tests refuse to run on database "${databaseName}": its name must contain "test"`)
}

export const ACCOUNTS = {
  admin: { name: "Test Admin", email: "admin@test.local", password: "AdminPass123!", role: "admin" },
  user: { name: "Test User", email: "user@test.local", password: "UserPass123!", role: "user" },
  other: { name: "Other User", email: "other@test.local", password: "OtherPass123!", role: "user" },
}

let passwordHashes = null

async function getPasswordHashes() {
  passwordHashes ??= Object.fromEntries(await Promise.all(
    Object.entries(ACCOUNTS).map(async ([key, account]) => [key, await hash(account.password)])
  ))

  return passwordHashes
}

// Удаляем в порядке, учитывающем внешние ключи, и создаём известный набор данных.
// Тестовые учётные записи сохраняют id между сбросами, чтобы выданные JWT
// оставались действительными; остальные пользователи удаляются.
export async function resetDatabase() {
  await prisma.orderItem.deleteMany()
  await prisma.order.deleteMany()
  await prisma.userProfile.deleteMany()
  await prisma.product.deleteMany()
  await prisma.category.deleteMany()

  const emails = Object.values(ACCOUNTS).map((account) => account.email)

  await prisma.user.deleteMany({ where: { email: { notIn: emails } } })

  const hashes = await getPasswordHashes()
  const users = {}

  for (const [key, { password, ...account }] of Object.entries(ACCOUNTS)) {
    users[key] = await prisma.user.upsert({
      where: { email: account.email },
      update: { name: account.name, role: account.role, passwordHash: hashes[key] },
      create: { ...account, passwordHash: hashes[key] },
    })
  }

  const accessories = await prisma.category.create({ data: { name: "Accessories", slug: "accessories" } })
  const laptops = await prisma.category.create({ data: { name: "Laptops", slug: "laptops" } })

  const mouse = await prisma.product.create({
    data: { name: "Wireless Mouse", price: 12000, categoryId: accessories.id, inStock: true },
  })
  const laptop = await prisma.product.create({
    data: { name: "Laptop Pro", price: 420000, categoryId: laptops.id, inStock: true, description: "16 GB RAM" },
  })
  const soldOut = await prisma.product.create({
    data: { name: "Old Keyboard", price: 9000, categoryId: accessories.id, inStock: false },
  })

  return {
    users,
    categories: { accessories, laptops },
    products: { mouse, laptop, soldOut },
  }
}

export async function closeDatabase() {
  await prisma.$disconnect()
}

export { prisma }
