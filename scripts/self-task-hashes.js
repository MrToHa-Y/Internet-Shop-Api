import * as argon2 from "argon2"

import { prisma } from "../backend/config/prisma.js"

const password = "SamePassword123!"

const users = await prisma.user.findMany({
  where: { email: { in: ["boris@example.com", "vera@example.com"] } },
  select: { email: true, passwordHash: true },
  orderBy: { id: "asc" },
})

if (users.length < 2) {
  console.log("Register Boris and Vera first (self-task item 6)")
  await prisma.$disconnect()
  process.exit(1)
}

const [boris, vera] = users

console.log("=== Item 10: two argon2.hash() calls for one string ===")
const hashA = await argon2.hash(password)
const hashB = await argon2.hash(password)
console.log("Hash A:", hashA)
console.log("Hash B:", hashB)

console.log("\n=== Item 11: comparing hashes with === ===")
console.log("Hash A === Hash B:     ", hashA === hashB)
console.log("Boris === Vera (DB):   ", boris.passwordHash === vera.passwordHash)
console.log("Boris (DB) === Hash A: ", boris.passwordHash === hashA)

console.log("\n=== Item 12: argon2.verify() ===")
console.log("verify(Hash A, password):     ", await argon2.verify(hashA, password))
console.log("verify(Hash B, password):     ", await argon2.verify(hashB, password))
console.log("verify(Boris DB, password):   ", await argon2.verify(boris.passwordHash, password))
console.log("verify(Vera DB, password):    ", await argon2.verify(vera.passwordHash, password))
console.log("verify(Boris DB, wrong):      ", await argon2.verify(boris.passwordHash, "wrong-password"))

await prisma.$disconnect()
