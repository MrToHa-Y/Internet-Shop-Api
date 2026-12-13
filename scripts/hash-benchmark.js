import * as argon2 from "argon2"

const password = "Example123!"

console.time("argon2.hash")
const hash = await argon2.hash(password)
console.timeEnd("argon2.hash")

console.time("argon2.verify")
await argon2.verify(hash, password)
console.timeEnd("argon2.verify")
