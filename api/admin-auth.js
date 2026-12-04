/**
 * MSK STUDIO - Server-Side Admin Authentication (.env / Vercel Environment Variables)
 * Reads ADMIN_ID & ADMIN_PASSWORD securely from process.env (never exposed to browser).
 */
const crypto = require("crypto");

const COOKIE_NAME = "msk_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function sha256Buffer(value) {
    return crypto.createHash("sha256").update(String(value || "")).digest();
}

function safeEqual(a, b) {
    return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function getSigningSecret(adminPassword) {
    return process.env.ADMIN_SESSION_SECRET || crypto.createHash("sha256").update("MSK_SESSION::" + adminPassword).digest("hex");
}

function signSession(adminId, secret) {
    const exp = Date.now() + SESSION_TTL_SECONDS * 1000;
    const payload = Buffer.from(JSON.stringify({ id: adminId, exp })).toString("base64url");
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
    return `${payload}.${sig}`;
}

function verifySession(token, expectedId, secret) {
    if (!token || typeof token !== "string") return false;
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;

    const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
    if (!safeEqual(sig, expectedSig)) return false;

    try {
        const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
        if (!data || !data.exp || Date.now() > Number(data.exp)) return false;
        return safeEqual(data.id, expectedId);
    } catch {
        return false;
    }
}

function parseCookies(cookieHeader) {
    const cookies = {};
    if (!cookieHeader) return cookies;
    cookieHeader.split(";").forEach(pair => {
        const idx = pair.indexOf("=");
        if (idx > -1) {
            const key = pair.slice(0, idx).trim();
            const val = decodeURIComponent(pair.slice(idx + 1).trim());
            cookies[key] = val;
        }
    });
    return cookies;
}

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

async function readJsonBody(req) {
    if (req.body && typeof req.body === "object") return req.body;
    if (typeof req.body === "string") {
        try { return JSON.parse(req.body); } catch { return {}; }
    }
    return new Promise((resolve) => {
        let raw = "";
        req.on("data", chunk => { raw += chunk; });
        req.on("end", () => {
            try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
        });
        req.on("error", () => resolve({}));
    });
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
        const secret = getSigningSecret(expectedPass);
        const cookies = parseCookies(req.headers.cookie);
        const authenticated = verifySession(cookies[COOKIE_NAME], expectedId, secret);
        return res.status(200).json({
            ok: true,
            mode: "env",
            authenticated,
            adminId: authenticated ? expectedId : null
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
