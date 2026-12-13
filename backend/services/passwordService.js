import * as argon2 from "argon2"

export function hash(password) {
  return argon2.hash(password)
}

export function verify(passwordHash, password) {
  return argon2.verify(passwordHash, password)
}
