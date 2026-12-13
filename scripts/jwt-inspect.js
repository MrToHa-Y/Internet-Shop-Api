import jwt from "jsonwebtoken"

import { jwtConfig } from "../backend/config/jwt.js"
import { verifyAccessToken } from "../backend/services/tokenService.js"

const token = process.argv[2]

if (!token || token.split(".").length !== 3) {
  console.log("Usage: node scripts/jwt-inspect.js <accessToken>")
  process.exit(1)
}

const [header, payload, signature] = token.split(".")

function decodePart(part) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"))
}

function showVerify(label, value) {
  try {
    const claims = verifyAccessToken(value)
    console.log(`${label}: OK, sub = ${claims.sub}, role = ${claims.role}`)
  } catch (error) {
    console.log(`${label}: ${error.name}: ${error.message}`)
  }
}

console.log("=== Three parts ===")
console.log("Header:   ", header)
console.log("Payload:  ", payload)
console.log("Signature:", signature)

console.log("\n=== Decoded without the secret ===")
const claims = decodePart(payload)
console.log("Header: ", decodePart(header))
console.log("Payload:", claims)
console.log("iat:", new Date(claims.iat * 1000).toLocaleString())
console.log("exp:", new Date(claims.exp * 1000).toLocaleString())
console.log("Lifetime:", claims.exp - claims.iat, "seconds")

console.log("\n=== Secrets ===")
console.log("passwordHash in payload:", "passwordHash" in claims)
console.log("JWT_SECRET inside token:", token.includes(jwtConfig.secret))

console.log("\n=== decode vs verify ===")
const forgedPayload = Buffer.from(JSON.stringify({ ...claims, role: "admin" })).toString("base64url")
const forged = `${header}.${forgedPayload}.${signature}`
console.log("jwt.decode(forged).role:", jwt.decode(forged).role)
showVerify("verify(forged)  ", forged)
showVerify("verify(original)", token)
