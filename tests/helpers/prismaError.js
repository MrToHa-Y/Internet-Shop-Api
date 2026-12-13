// Ошибка в форме PrismaClientKnownRequestError: сервисам важен только code.
export function prismaError(code) {
  return Object.assign(new Error(`Prisma error ${code}`), { code })
}
