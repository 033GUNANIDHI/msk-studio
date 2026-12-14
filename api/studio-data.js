/**
 * MSK STUDIO - Public Live Studio Data API (/api/studio-data)
 * Serves instant live portfolio, offer banner, slider, reviews, seasonal theme, coupons, pricing & order tracking.
 */
const fs = require("fs");
const path = require("path");
const { isRequestAuthenticated } = require("./_auth");
const { isSupabaseConfigured, fetchFullSnapshot, lookupOrderByCode } = require("./_supabase");

module.exports = async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

    if (req.method !== "GET") {
        return res.status(405).json({ ok: false, error: "Method not allowed" });
    }

    const parsedUrl = new URL(req.url || "/api/studio-data", "http://localhost");
    const trackCode = parsedUrl.searchParams.get("track");

    if (trackCode !== null) {
        if (!isSupabaseConfigured()) {
            return res.status(200).json({ ok: true, found: false, offline: true });
        }
        try {
            const order = await lookupOrderByCode(trackCode);
            return res.status(200).json({ ok: true, found: Boolean(order), order });
        } catch (err) {
            return res.status(500).json({ ok: false, error: err.message || "Order lookup failed" });
        }
    }

    if (isSupabaseConfigured()) {
        try {
            const authStatus = isRequestAuthenticated(req);
            const includeSecurityHash = !authStatus.envAuthEnabled || authStatus.authenticated;
            const snapshot = await fetchFullSnapshot({ includeSecurityHash });
            return res.status(200).json(snapshot);
        } catch (err) {
            return res.status(500).json({
                ok: false,
                backend: "supabase",
                error: err.message || "Failed loading studio data from Supabase"
            });
        }
    }

    // Fallback: serve static studio-data.json if Supabase isn't configured yet
    try {
        const snapPath = path.join(process.cwd(), "studio-data.json");
        const raw = fs.existsSync(snapPath) ? JSON.parse(fs.readFileSync(snapPath, "utf8")) : {};
        return res.status(200).json({
            ok: true,
            backend: "static",
            ...raw
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: "Could not read studio-data.json" });
    }
};
