import { createHash } from "node:crypto"
import * as argon2 from "argon2"

const password = "Example123!"

function sha256(value) {
  return createHash("sha256").update(value).digest("hex")
}

console.log("SHA-256 1:", sha256(password))
console.log("SHA-256 2:", sha256(password))
console.log("Equal:", sha256(password) === sha256(password))

const rounds = 100000
let start = performance.now()

for (let i = 0; i < rounds; i++) {
  sha256(`guess-${i}`)
}

const shaMs = (performance.now() - start) / rounds

start = performance.now()
await argon2.hash(password)
const argonMs = performance.now() - start

console.log(`SHA-256:  ${shaMs.toFixed(4)} ms, ~${Math.round(1000 / shaMs)} guesses per second`)
console.log(`Argon2id: ${argonMs.toFixed(0)} ms, ~${Math.round(1000 / argonMs)} guesses per second`)
console.log(`Argon2id is ~${Math.round(argonMs / shaMs)} times slower`)
