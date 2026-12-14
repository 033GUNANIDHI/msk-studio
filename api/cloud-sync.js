/**
 * MSK STUDIO - Server-Side Supabase Cloud Sync API (/api/cloud-sync)
 * Instant cross-device Admin sync across all phones & PCs without GitHub tokens or rebuild delays.
 */
const { isRequestAuthenticated, readJsonBody } = require("./_auth");
const {
    getSupabaseConfig,
    isSupabaseConfigured,
    sbFetch,
    uploadDataUrlToStorage,
    deleteStorageObjectByUrl,
    mapRowToItem,
    mapItemToRow,
    upsertSetting,
    seedFromLocalJsonIfNeeded,
    fetchFullSnapshot
} = require("./_supabase");

const ALLOWED_SETTING_KEYS = new Set([
    "customConfig",
    "customLogo",
    "offerBanner",
    "beforeAfter",
    "testimonials",
    "securityKeyHash",
    "seasonalTheme",
    "promoCoupons",
    "customServices",
    "orderStatuses"
]);

async function getCurrentDeletedIds() {
    const rows = await sbFetch("/rest/v1/studio_settings?key=eq.deletedIds&select=value");
    if (Array.isArray(rows) && rows[0] && Array.isArray(rows[0].value)) {
        return rows[0].value.map(Number);
    }
    return [];
}

async function processSettingValue(key, rawValue) {
    if (key === "customLogo") {
        if (typeof rawValue === "string" && rawValue.startsWith("data:image/")) {
            return await uploadDataUrlToStorage(rawValue, `branding/logo_${Date.now()}`);
        }
        return rawValue || null;
    }

    if (key === "offerBanner" && rawValue && typeof rawValue === "object") {
        const copy = { ...rawValue };
        if (copy.image && copy.image.startsWith("data:image/")) {
            const url = await uploadDataUrlToStorage(copy.image, `offers/offer_${Date.now()}`);
            copy.image = url;
            copy.cloudUrl = url;
        }
        return copy;
    }

    if (key === "beforeAfter" && rawValue && typeof rawValue === "object") {
        const copy = { ...rawValue };
        if (copy.beforeImage && copy.beforeImage.startsWith("data:image/")) {
            const url = await uploadDataUrlToStorage(copy.beforeImage, `slider/before_${Date.now()}`);
            copy.beforeImage = url;
            copy.beforeCloudUrl = url;
        }
        if (copy.afterImage && copy.afterImage.startsWith("data:image/")) {
            const url = await uploadDataUrlToStorage(copy.afterImage, `slider/after_${Date.now()}`);
            copy.afterImage = url;
            copy.afterCloudUrl = url;
        }
        return copy;
    }

    if (key === "testimonials" && Array.isArray(rawValue)) {
        return await Promise.all(
            rawValue.map(async (rev) => {
                const copy = { ...rev };
                if (copy.avatar && copy.avatar.startsWith("data:image/")) {
                    const url = await uploadDataUrlToStorage(copy.avatar, `reviews/rev_${copy.id || Date.now()}`);
                    copy.avatar = url;
                    copy.cloudUrl = url;
                }
                return copy;
            })
        );
    }

    return rawValue;
}

module.exports = async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

    const { bucket } = getSupabaseConfig();
    const available = isSupabaseConfigured();

    if (req.method === "GET") {
        return res.status(200).json({
            ok: true,
            available,
            mode: available ? "supabase" : "not_configured",
            bucket
        });
    }

    if (req.method !== "POST") {
        return res.status(405).json({ ok: false, error: "Method not allowed" });
    }

    if (!available) {
        return res.status(400).json({
            ok: false,
            error: "Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables."
        });
    }

    // Require server .env session when ADMIN_ID & ADMIN_PASSWORD are configured
    const authStatus = isRequestAuthenticated(req);
    if (authStatus.envAuthEnabled && !authStatus.authenticated) {
        return res.status(401).json({
            ok: false,
            error: "Admin login required before publishing changes."
        });
    }

    try {
        await seedFromLocalJsonIfNeeded();
        const body = await readJsonBody(req);
        const action = body.action || "sync_all";

        if (action === "upsert_item") {
            const rawItem = body.item;
            if (!rawItem || typeof rawItem !== "object") {
                return res.status(400).json({ ok: false, error: "Missing portfolio item payload." });
            }

            const itemCopy = { ...rawItem };
            const itemId = Number(itemCopy.id) || Date.now();
            itemCopy.id = itemId;

            if (itemCopy.image && itemCopy.image.startsWith("data:image/")) {
                const publicUrl = await uploadDataUrlToStorage(itemCopy.image, `portfolio/art_${itemId}_${Date.now()}`);
                itemCopy.image = publicUrl;
                itemCopy.cloudUrl = publicUrl;
            }

            const row = mapItemToRow(itemCopy);
            const savedRows = await sbFetch("/rest/v1/portfolio_items?on_conflict=id", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Prefer: "resolution=merge-duplicates,return=representation"
                },
                body: JSON.stringify([row])
            });

            // If this ID was previously in deletedIds (e.g. re-created preset), clear it
            const deletedIds = await getCurrentDeletedIds();
            if (deletedIds.includes(itemId)) {
                await upsertSetting("deletedIds", deletedIds.filter(d => d !== itemId));
            }

            const snapshot = await fetchFullSnapshot({ includeSecurityHash: true });
            return res.status(200).json({
                ok: true,
                synced: true,
                mode: "supabase",
                item: Array.isArray(savedRows) && savedRows[0] ? mapRowToItem(savedRows[0]) : mapRowToItem(row),
                snapshot
            });
        }

        if (action === "delete_item") {
            const id = Number(body.id);
            if (!id || Number.isNaN(id)) {
                return res.status(400).json({ ok: false, error: "Valid numeric item id required." });
            }

            const existingRows = await sbFetch(`/rest/v1/portfolio_items?id=eq.${id}&select=id,image,cloud_url`).catch(() => []);
            await sbFetch(`/rest/v1/portfolio_items?id=eq.${id}`, {
                method: "DELETE"
            });

            if (Array.isArray(existingRows) && existingRows[0]) {
                await deleteStorageObjectByUrl(existingRows[0].image || existingRows[0].cloud_url);
            }

            const deletedIds = await getCurrentDeletedIds();
            if (!deletedIds.includes(id)) {
                deletedIds.push(id);
                await upsertSetting("deletedIds", deletedIds);
            }

            const snapshot = await fetchFullSnapshot({ includeSecurityHash: true });
            return res.status(200).json({
                ok: true,
                synced: true,
                mode: "supabase",
                deletedId: id,
                snapshot
            });
        }

        if (action === "save_setting") {
            const key = String(body.key || "").trim();
            if (!ALLOWED_SETTING_KEYS.has(key)) {
                return res.status(400).json({ ok: false, error: `Unsupported setting key: ${key}` });
            }

            const processedValue = await processSettingValue(key, body.value);
            await upsertSetting(key, processedValue);

            const snapshot = await fetchFullSnapshot({ includeSecurityHash: true });
            return res.status(200).json({
                ok: true,
                synced: true,
                mode: "supabase",
                key,
                value: processedValue,
                snapshot
            });
        }

        // Default: sync_all (refresh / verify connection & return authoritative snapshot)
        const snapshot = await fetchFullSnapshot({ includeSecurityHash: true });
        return res.status(200).json({
            ok: true,
            synced: true,
            mode: "supabase",
            snapshot
        });
    } catch (err) {
        return res.status(500).json({
            ok: false,
            error: err.message || "Supabase cloud sync failed"
        });
    }
};
