const DEMO_COOKIE = "demo_session"

export function createDemoCookie(req, res) {
  res.cookie(DEMO_COOKIE, "demo-value", {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 10 * 60 * 1000,
  })

  res.json({ message: "Demo cookie created" })
}

export function checkDemoCookie(req, res) {
  const cookies = (req.headers.cookie ?? "").split(";").map((part) => part.trim())

  res.json({
    cookieReceived: cookies.some((part) => part.startsWith(`${DEMO_COOKIE}=`)),
  })
}
