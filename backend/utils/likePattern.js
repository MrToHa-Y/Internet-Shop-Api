// Сравнение без учёта регистра Prisma выполняет через ILIKE, где % и _ —
// шаблоны. Экранируем их, чтобы ?category=% не совпадал со всеми строками.
export function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, "\\$&")
}
