export function createHealthService({ db }) {
  return {
    async checkDatabase() {
      try {
        await db.$queryRaw`SELECT 1`

        return { ok: true }
      } catch (error) {
        return { ok: false, error }
      }
    },
  }
}
