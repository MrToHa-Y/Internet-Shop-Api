// Наибольшее значение типа INTEGER в PostgreSQL.
export const MAX_ID = 2147483647

export function isPossibleId(id) {
  return Number.isInteger(id) && id >= 1 && id <= MAX_ID
}
