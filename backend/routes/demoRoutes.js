import express from "express"

import { createDemoCookie, checkDemoCookie } from "../controllers/demoController.js"

const router = express.Router()

router.post("/", createDemoCookie)
router.get("/", checkDemoCookie)

export default router
