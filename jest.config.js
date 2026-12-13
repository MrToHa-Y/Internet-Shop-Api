export default {
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/**/*.test.js"],
  setupFiles: ["<rootDir>/tests/setup/env.js"],
  // Prisma 7 генерирует клиент на TypeScript. Node запускает его сам,
  // а Jest — через трансформер, который только удаляет аннотации типов.
  transform: {
    "\\.ts$": "<rootDir>/tests/support/stripTypes.cjs",
  },
  extensionsToTreatAsEsm: [".ts"],
  moduleFileExtensions: ["js", "mjs", "cjs", "ts", "json", "node"],
  clearMocks: true,
  restoreMocks: true,
}
