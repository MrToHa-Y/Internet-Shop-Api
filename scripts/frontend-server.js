import http from "node:http"
import path from "node:path"
import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

const PORT = Number(process.env.FRONTEND_PORT) || 5500
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "frontend")

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
}

function sendText(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" })
  res.end(text)
}

const server = http.createServer(async (req, res) => {
  let urlPath

  try {
    urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname)
  } catch {
    return sendText(res, 400, "Bad request")
  }

  const filePath = path.join(root, urlPath === "/" ? "index.html" : urlPath)

  if (!filePath.startsWith(root + path.sep)) {
    return sendText(res, 403, "Forbidden")
  }

  try {
    const content = await readFile(filePath)

    res.writeHead(200, {
      "Content-Type": CONTENT_TYPES[path.extname(filePath)] ?? "application/octet-stream",
    })
    res.end(content)
  } catch {
    sendText(res, 404, "Not found")
  }
})

server.listen(PORT, () => {
  console.log(`Frontend: http://localhost:${PORT}`)
})
