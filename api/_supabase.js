/**
 * MSK STUDIO - Shared Supabase REST & Storage Helper (Zero external dependencies)
 * Uses SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY from Vercel Environment Variables.
 */
const fs = require("fs");
const path = require("path");

const DEFAULT_BUCKET = "msk-media";

function getSupabaseConfig() {
    let url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
    // Strip trailing /rest/v1 or /storage/v1 if copied from Supabase Data API page
    url = url.replace(/\/(?:rest|storage)\/v1$/i, "");
    // Support accidental dashboard URL paste by converting to *.supabase.co
    const dashMatch = url.match(/^https?:\/\/(?:app\.)?supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
    if (dashMatch) {
        url = `https://${dashMatch[1]}.supabase.co`;
    }
    const serviceKey = (
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPABASE_SECRET_KEY ||
        ""
    ).trim();
    const bucket = (process.env.SUPABASE_MEDIA_BUCKET || DEFAULT_BUCKET).trim() || DEFAULT_BUCKET;
    return { url, serviceKey, bucket };
}

function isSupabaseConfigured() {
    const { url, serviceKey } = getSupabaseConfig();
    return Boolean(url && serviceKey);
}

function getSupabaseAuthHeaders(serviceKey) {
    // New sb_secret_* keys are not JWTs and must use only the `apikey` header;
    // legacy eyJ* service_role keys use both `apikey` and `Authorization: Bearer`.
    if (String(serviceKey).startsWith("sb_secret_")) {
        return { apikey: serviceKey };
    }
    return {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
    };
}

async function sbFetch(apiPath, options = {}) {
    const { url, serviceKey } = getSupabaseConfig();
    if (!url || !serviceKey) {
        throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured.");
    }
    if (serviceKey.startsWith("sb_publishable_")) {
        throw new Error("Wrong key in SUPABASE_SERVICE_ROLE_KEY: found sb_publishable_... key. Replace it in Vercel with your Secret key (sb_secret_...) or legacy service_role key.");
    }

    const headers = {
        ...getSupabaseAuthHeaders(serviceKey),
        ...(options.headers || {})
    };

    const res = await fetch(`${url}${apiPath}`, {
        ...options,
        headers,
        cache: "no-store"
    });

    if (!res.ok) {
        const text = await res.text().catch(() => "");
        let parsed = null;
        try { parsed = JSON.parse(text); } catch {}
        const msg = (parsed && (parsed.message || parsed.error || parsed.hint)) || text || `HTTP ${res.status}`;
        if (String(msg).includes("does not exist") || String(msg).includes("Could not find the table")) {
            throw new Error(`Supabase table/bucket missing (${msg}). Run supabase-setup.sql in Supabase SQL Editor first.`);
        }
        throw new Error(`Supabase error (${res.status}): ${msg}`);
    }

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
        return await res.json();
    }
    return null;
}

let bucketChecked = false;
async function ensureMediaBucket() {
    if (bucketChecked) return;
    const { url, serviceKey, bucket } = getSupabaseConfig();
    const authHeaders = getSupabaseAuthHeaders(serviceKey);
    const res = await fetch(`${url}/storage/v1/bucket/${encodeURIComponent(bucket)}`, {
        headers: authHeaders,
        cache: "no-store"
    });
    if (res.ok) {
        bucketChecked = true;
        return;
    }

    const createRes = await fetch(`${url}/storage/v1/bucket`, {
        method: "POST",
        headers: {
            ...authHeaders,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ id: bucket, name: bucket, public: true })
    });
    if (createRes.ok || createRes.status === 409) {
        bucketChecked = true;
        return;
    }
    const errText = await createRes.text().catch(() => "");
    throw new Error(`Could not create storage bucket "${bucket}": ${errText}`);
}

const MIME_BY_EXT = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif"
};

async function uploadDataUrlToStorage(dataUrl, objectPathPrefix) {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
        return dataUrl;
    }
    const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) return dataUrl;

    const rawExt = match[1].toLowerCase();
    const ext = rawExt === "png" ? "png" : rawExt === "webp" ? "webp" : rawExt === "gif" ? "gif" : "jpg";
    const mime = MIME_BY_EXT[ext] || "image/jpeg";
    const buffer = Buffer.from(match[2], "base64");

    await ensureMediaBucket();

    const { url, serviceKey, bucket } = getSupabaseConfig();
    const objectPath = `${objectPathPrefix}.${ext}`.replace(/^\/+/, "");
    const uploadRes = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`, {
        method: "POST",
        headers: {
            ...getSupabaseAuthHeaders(serviceKey),
            "Content-Type": mime,
            "x-upsert": "true",
            "Cache-Control": "31536000"
        },
        body: buffer
    });

    if (!uploadRes.ok) {
        const errText = await uploadRes.text().catch(() => "");
        throw new Error(`Image upload failed (${uploadRes.status}): ${errText}`);
    }

    return `${url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectPath}`;
}

async function deleteStorageObjectByUrl(imageUrl) {
    if (!imageUrl || typeof imageUrl !== "string") return;
    const { url, serviceKey, bucket } = getSupabaseConfig();
    const prefix = `${url}/storage/v1/object/public/${bucket}/`;
    if (!imageUrl.startsWith(prefix)) return;

    const objectPath = imageUrl.slice(prefix.length).split("?")[0];
    if (!objectPath) return;

    try {
        await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`, {
            method: "DELETE",
            headers: getSupabaseAuthHeaders(serviceKey)
        });
    } catch {
        // Best-effort cleanup
    }
}

function mapRowToItem(row) {
    return {
        id: Number(row.id),
        title: row.title || "",
        category: row.category || "frames",
        tag: row.tag || "",
        badge: row.badge || "",
        subtitle: row.subtitle || "",
        mediaType: row.media_type || "image",
        videoUrl: row.video_url || "",
        image: row.image || "",
        cloudUrl: row.cloud_url || row.image || "",
        ratio: row.ratio || "auto",
        dimensions: row.dimensions || null,
        createdAt: Number(row.created_at) || Number(row.id),
        updatedAt: Number(row.updated_at) || Number(row.id)
    };
}

function mapItemToRow(item) {
    const now = Date.now();
    const id = Number(item.id) || now;
    return {
        id,
        title: String(item.title || "").trim() || "Untitled Artwork",
        category: String(item.category || "frames").trim(),
        tag: String(item.tag || "").trim(),
        badge: String(item.badge || "").trim(),
        subtitle: String(item.subtitle || "").trim(),
        media_type: String(item.mediaType || (item.videoUrl ? "video" : "image")),
        video_url: String(item.videoUrl || "").trim(),
        image: String(item.image || "assets/images/logo.jpg"),
        cloud_url: String(item.cloudUrl || item.image || ""),
        ratio: String(item.ratio || "auto"),
        dimensions: item.dimensions || null,
        created_at: Number(item.createdAt) || id,
        updated_at: now
    };
}

async function upsertSetting(key, value) {
    const now = Date.now();
    await sbFetch("/rest/v1/studio_settings?on_conflict=key", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Prefer: "resolution=merge-duplicates,return=representation"
        },
        body: JSON.stringify([{ key, value, updated_at: now }])
    });
    return now;
}

async function seedFromLocalJsonIfNeeded() {
    const existingSeed = await sbFetch("/rest/v1/studio_settings?key=eq.seeded_v1&select=key");
    if (Array.isArray(existingSeed) && existingSeed.length > 0) {
        return false;
    }

    const snapPath = path.join(process.cwd(), "studio-data.json");
    let localSnap = null;
    try {
        if (fs.existsSync(snapPath)) {
            localSnap = JSON.parse(fs.readFileSync(snapPath, "utf8"));
        }
    } catch {
        localSnap = null;
    }

    if (localSnap) {
        if (Array.isArray(localSnap.portfolioItems) && localSnap.portfolioItems.length > 0) {
            const rows = localSnap.portfolioItems.map(mapItemToRow);
            await sbFetch("/rest/v1/portfolio_items?on_conflict=id", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Prefer: "resolution=ignore-duplicates"
                },
                body: JSON.stringify(rows)
            });
        }

        const settingKeys = [
            ["customLogo", localSnap.customLogo ?? null],
            ["customConfig", localSnap.customConfig ?? {}],
            ["offerBanner", localSnap.offerBanner ?? null],
            ["beforeAfter", localSnap.beforeAfter ?? null],
            ["testimonials", Array.isArray(localSnap.testimonials) ? localSnap.testimonials : []],
            ["securityKeyHash", localSnap.securityKeyHash ?? null]
        ];

        const now = Date.now();
        const settingRows = settingKeys
            .filter(([, val]) => val !== undefined && val !== null)
            .map(([key, value]) => ({ key, value, updated_at: now }));

        if (settingRows.length > 0) {
            await sbFetch("/rest/v1/studio_settings?on_conflict=key", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Prefer: "resolution=ignore-duplicates"
                },
                body: JSON.stringify(settingRows)
            });
        }
    }

    await upsertSetting("seeded_v1", { seededAt: Date.now() });
    return true;
}

async function fetchFullSnapshot({ includeSecurityHash = false } = {}) {
    await seedFromLocalJsonIfNeeded();

    const [itemRows, settingRows] = await Promise.all([
        sbFetch("/rest/v1/portfolio_items?select=*&order=id.desc"),
        sbFetch("/rest/v1/studio_settings?select=*")
    ]);

    const settingsMap = {};
    let maxUpdatedAt = 0;
    (settingRows || []).forEach(r => {
        settingsMap[r.key] = r.value;
        if (Number(r.updated_at) > maxUpdatedAt) {
            maxUpdatedAt = Number(r.updated_at);
        }
    });

    const portfolioItems = (itemRows || []).map(row => {
        const mapped = mapRowToItem(row);
        if (mapped.updatedAt > maxUpdatedAt) maxUpdatedAt = mapped.updatedAt;
        return mapped;
    });

    const snap = {
        ok: true,
        version: 2,
        backend: "supabase",
        updatedAt: maxUpdatedAt || Date.now(),
        customLogo: settingsMap.customLogo ?? null,
        customConfig: settingsMap.customConfig ?? {},
        offerBanner: settingsMap.offerBanner ?? null,
        beforeAfter: settingsMap.beforeAfter ?? null,
        testimonials: Array.isArray(settingsMap.testimonials) ? settingsMap.testimonials : [],
        seasonalTheme: settingsMap.seasonalTheme ?? { theme: "winter", showToggle: true },
        promoCoupons: Array.isArray(settingsMap.promoCoupons) ? settingsMap.promoCoupons : [],
        customServices: settingsMap.customServices ?? null,
        deletedIds: Array.isArray(settingsMap.deletedIds) ? settingsMap.deletedIds.map(Number) : [],
        portfolioItems
    };

    if (includeSecurityHash) {
        snap.securityKeyHash = settingsMap.securityKeyHash ?? null;
        snap.orderStatuses = Array.isArray(settingsMap.orderStatuses) ? settingsMap.orderStatuses : [];
    }

    return snap;
}

async function lookupOrderByCode(queryCode) {
    const clean = String(queryCode || "").trim().toUpperCase();
    if (!clean) return null;
    const rows = await sbFetch("/rest/v1/studio_settings?key=eq.orderStatuses&select=value");
    const list = (Array.isArray(rows) && rows[0] && Array.isArray(rows[0].value)) ? rows[0].value : [];
    const found = list.find(o => String(o.orderCode || "").trim().toUpperCase() === clean);
    if (!found) return null;
    return {
        orderCode: found.orderCode,
        customerName: found.customerName || "",
        itemTitle: found.itemTitle || "",
        status: found.status || "Order Confirmed",
        note: found.note || "",
        updatedAt: found.updatedAt || Date.now()
    };
}

module.exports = {
    getSupabaseConfig,
    isSupabaseConfigured,
    sbFetch,
    ensureMediaBucket,
    uploadDataUrlToStorage,
    deleteStorageObjectByUrl,
    mapRowToItem,
    mapItemToRow,
    upsertSetting,
    seedFromLocalJsonIfNeeded,
    fetchFullSnapshot,
    lookupOrderByCode
};
