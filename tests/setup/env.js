import { tmpdir } from "node:os"
import { join } from "node:path"

import dotenv from "dotenv"

// Локально переменные берутся из .env.test, в CI — из env workflow
// (уже заданные значения dotenv не перезаписывает).
dotenv.config({ path: ".env.test", quiet: true })

process.env.NODE_ENV = "test"
process.env.LOG_LEVEL ??= "silent"
process.env.UPLOAD_DIR ??= join(tmpdir(), "internet-shop-test-uploads")
