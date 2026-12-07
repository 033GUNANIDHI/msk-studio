/**
 * MSK STUDIO - Server-Side Admin Authentication (.env / Vercel Environment Variables)
 * Reads ADMIN_ID & ADMIN_PASSWORD securely from process.env (never exposed to browser).
 */
const {
    COOKIE_NAME,
    SESSION_TTL_SECONDS,
    safeEqual,
    getSigningSecret,
    signSession,
    isRequestAuthenticated,
    readJsonBody
} = require("./_auth");

function buildCookieHeader(value, maxAge, isHttps) {
    const parts = [
        `${COOKIE_NAME}=${encodeURIComponent(value)}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        `Max-Age=${maxAge}`
    ];
    if (isHttps) parts.push("Secure");
    return parts.join("; ");
}

module.exports = async (req, res) => {
    res.setHeader("Cache-Control", "no-store");

    const expectedId = (process.env.ADMIN_ID || "").trim();
    const expectedPass = process.env.ADMIN_PASSWORD || "";
    const isConfigured = Boolean(expectedId && expectedPass);
    const isHttps = req.headers["x-forwarded-proto"] === "https";

    if (req.method === "GET") {
        if (!isConfigured) {
            return res.status(200).json({ ok: true, mode: "not_configured", authenticated: false });
        }
        const status = isRequestAuthenticated(req);
        return res.status(200).json({
            ok: true,
            mode: "env",
            authenticated: status.authenticated,
            adminId: status.adminId
        });
    }

    if (req.method === "POST") {
        const body = await readJsonBody(req);
        const action = body.action || "login";

        if (action === "logout") {
            res.setHeader("Set-Cookie", buildCookieHeader("", 0, isHttps));
            return res.status(200).json({ ok: true, authenticated: false });
        }

        if (!isConfigured) {
            return res.status(400).json({
                ok: false,
                error: "ADMIN_ID and ADMIN_PASSWORD are not set in .env / Vercel Environment Variables yet."
            });
        }

        const adminId = String(body.adminId || "").trim();
        const password = String(body.password || "");

        if (!adminId || !password) {
            return res.status(400).json({ ok: false, error: "Please enter both Admin ID and Password." });
        }

        if (safeEqual(adminId, expectedId) && safeEqual(password, expectedPass)) {
            const secret = getSigningSecret(expectedPass);
            const token = signSession(expectedId, secret);
            res.setHeader("Set-Cookie", buildCookieHeader(token, SESSION_TTL_SECONDS, isHttps));
            return res.status(200).json({ ok: true, mode: "env", authenticated: true, adminId: expectedId });
        }

        return res.status(401).json({ ok: false, error: "Invalid Admin ID or Password!" });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
};
