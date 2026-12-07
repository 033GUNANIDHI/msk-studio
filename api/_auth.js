/**
 * MSK STUDIO - Shared Server-Side Auth Verification Helper
 */
const crypto = require("crypto");

const COOKIE_NAME = "msk_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24;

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

function isRequestAuthenticated(req) {
    const expectedId = (process.env.ADMIN_ID || "").trim();
    const expectedPass = process.env.ADMIN_PASSWORD || "";
    if (!expectedId || !expectedPass) {
        return { envAuthEnabled: false, authenticated: false, adminId: null };
    }
    const secret = getSigningSecret(expectedPass);
    const cookies = parseCookies(req.headers.cookie);
    const authenticated = verifySession(cookies[COOKIE_NAME], expectedId, secret);
    return { envAuthEnabled: true, authenticated, adminId: authenticated ? expectedId : null };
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

module.exports = {
    COOKIE_NAME,
    SESSION_TTL_SECONDS,
    safeEqual,
    getSigningSecret,
    signSession,
    verifySession,
    parseCookies,
    isRequestAuthenticated,
    readJsonBody
};
