import { prisma } from "../backend/config/prisma.js"

async function main() {
  const laptops = await prisma.category.upsert({
    where: { name: "Ноутбуки" },
    update: { slug: "laptops" },
    create: { name: "Ноутбуки", slug: "laptops" },
  })

  const accessories = await prisma.category.upsert({
    where: { name: "Аксессуары" },
    update: { slug: "accessories" },
    create: { name: "Аксессуары", slug: "accessories" },
  })

  console.log({ laptops, accessories })

  const existingLaptop = await prisma.product.findFirst({
    where: {
      name: "Laptop Pro",
    },
  })

  if (!existingLaptop) {
    await prisma.product.create({
      data: {
        name: "Laptop Pro",
        price: 420000,
        description: "Тестовый ноутбук",
        categoryId: laptops.id,
        inStock: true,
      },
    })
  }

  const existingMouse = await prisma.product.findFirst({
    where: {
      name: "Wireless Mouse",
    },
  })

  if (!existingMouse) {
    await prisma.product.create({
      data: {
        name: "Wireless Mouse",
        price: 12000,
        description: "Тестовая беспроводная мышь",
        categoryId: accessories.id,
        inStock: true,
      },
    })
  }
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (error) => {
    console.error(error)
    await prisma.$disconnect()
    process.exit(1)
  })
