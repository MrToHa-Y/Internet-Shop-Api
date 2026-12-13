// Jest-трансформер для .ts: тот же механизм удаления типов, которым Node 22.18+
// запускает сгенерированный Prisma Client без отдельной сборки.
const { stripTypeScriptTypes } = require("node:module")

module.exports = {
  process(sourceText) {
    return { code: stripTypeScriptTypes(sourceText) }
  },
}
