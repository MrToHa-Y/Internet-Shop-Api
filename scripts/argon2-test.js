import * as argon2 from "argon2"

const password = "Example123!"

const hash1 = await argon2.hash(password)
const hash2 = await argon2.hash(password)

console.log("Hash 1:", hash1)
console.log("Hash 2:", hash2)
console.log("Equal:", hash1 === hash2)

console.log(
  "Verify hash1:",
  await argon2.verify(hash1, password)
)

console.log(
  "Wrong password:",
  await argon2.verify(hash1, "wrong-password")
)
