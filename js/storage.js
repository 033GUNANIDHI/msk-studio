/**
 * MSK STUDIO - Persistent Storage, Image Optimizer, Security Key & Supabase Cloud Sync Engine
 * Uses /api/studio-data & /api/cloud-sync (Supabase) as single source of truth across all devices,
 * with local IndexedDB fallback for offline/file:// preview mode.
 */

const MSK_DB_NAME = "MSK_Studio_Database";
const MSK_DB_VERSION = 1;
const STORE_PORTFOLIO = "portfolio_items";
const STORE_SETTINGS = "studio_settings";

const LOCAL_SEC_HASH_KEY = "msk_admin_security_hash";

class MSKStorage {
    constructor() {
        this.db = null;
        this.readyPromise = this.initDB();
        this._cloudCache = null;
        this._serverSyncMeta = null;
    }

    initDB() {
        return new Promise((resolve) => {
            try {
                const request = indexedDB.open(MSK_DB_NAME, MSK_DB_VERSION);

                request.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(STORE_PORTFOLIO)) {
                        db.createObjectStore(STORE_PORTFOLIO, { keyPath: "id", autoIncrement: true });
                    }
                    if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
                        db.createObjectStore(STORE_SETTINGS, { keyPath: "key" });
                    }
                };

                request.onsuccess = (e) => {
                    this.db = e.target.result;
                    resolve(this.db);
                };

                request.onerror = (e) => {
                    console.error("IndexedDB error:", e.target.error);
                    resolve(null);
                };
            } catch (err) {
                console.warn("IndexedDB unavailable:", err);
                resolve(null);
            }
        });
    }

    async getDB() {
        if (!this.db) {
            await this.readyPromise;
        }
        return this.db;
    }

    /* ======================================================================
       SHA-256 Security Key Hashing (Works on HTTPS & file://)
       ====================================================================== */
    async hashSecurityKey(plainText) {
        const text = String(plainText || "");
        if (!text) return "";

        if (window.crypto && window.crypto.subtle) {
            try {
                const enc = new TextEncoder().encode("MSK_SEC_SALT::" + text);
                const buf = await window.crypto.subtle.digest("SHA-256", enc);
                return Array.from(new Uint8Array(buf))
                    .map(b => b.toString(16).padStart(2, "0"))
                    .join("");
            } catch {
                // Fallback below
            }
        }
        return this._sha256Fallback("MSK_SEC_SALT::" + text);
    }

    _sha256Fallback(ascii) {
        const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
        const mathPow = Math.pow;
        const maxWord = mathPow(2, 32);
        let result = "";
        const words = [];
        const asciiBitLength = ascii.length * 8;
        let hash = (this._shaHashCache = this._shaHashCache || []);
        let k = (this._shaKCache = this._shaKCache || []);
        let primeCounter = k.length;

        const isComposite = {};
        for (let candidate = 2; primeCounter < 64; candidate++) {
            if (!isComposite[candidate]) {
                for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
                hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
                k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
            }
        }

        ascii += "\x80";
        while ((ascii.length % 64) - 56) ascii += "\x00";
        for (let i = 0; i < ascii.length; i++) {
            const j = ascii.charCodeAt(i);
            if (j >> 8) return "";
            words[i >> 2] |= j << (((3 - i) % 4) * 8);
        }
        words[words.length] = (asciiBitLength / maxWord) | 0;
        words[words.length] = asciiBitLength;

        const h = hash.slice(0, 8);
        for (let j = 0; j < words.length;) {
            const w = words.slice(j, (j += 16));
            const oldHash = h.slice(0);
            for (let i = 0; i < 64; i++) {
                const w15 = w[i - 15], w2 = w[i - 2];
                const a = h[0], e = h[4];
                const temp1 =
                    h[7] +
                    (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
                    ((e & h[5]) ^ (~e & h[6])) +
                    k[i] +
                    (w[i] =
                        i < 16
                            ? w[i]
                            : (w[i - 16] +
                                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                                  w[i - 7] +
                                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                              0);
                const temp2 =
                    (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
                    ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]));
                h.unshift((temp1 + temp2) | 0);
                h.pop();
                h[4] = (h[4] + temp1) | 0;
            }
            for (let i = 0; i < 8; i++) h[i] = (h[i] + oldHash[i]) | 0;
        }
        for (let i = 0; i < 8; i++) {
            for (let j = 3; j + 1; j--) {
                const b = (h[i] >> (j * 8)) & 255;
                result += (b < 16 ? "0" : "") + b.toString(16);
            }
        }
        return result;
    }

    /* ======================================================================
       Video URL Parser (YouTube / Shorts / Instagram Reels / MP4)
       ====================================================================== */
    parseVideoUrl(rawUrl) {
        const url = String(rawUrl || "").trim();
        if (!url) return null;

        const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,15})/);
        if (ytMatch) {
            const vidId = ytMatch[1];
            return {
                provider: "youtube",
                isVertical: url.includes("/shorts/"),
                embedUrl: `https://www.youtube.com/embed/${vidId}?autoplay=1&rel=0`,
                thumbUrl: `https://img.youtube.com/vi/${vidId}/hqdefault.jpg`,
                originalUrl: url
            };
        }

        if (/\.(mp4|webm|mov)(\?.*)?$/i.test(url)) {
            return {
                provider: "mp4",
                isVertical: false,
                embedUrl: url,
                thumbUrl: null,
                originalUrl: url
            };
        }

        if (/instagram\.com\/(reel|p|tv)\//i.test(url)) {
            return {
                provider: "instagram",
                isVertical: true,
                embedUrl: url,
                thumbUrl: null,
                originalUrl: url
            };
        }

        return {
            provider: "link",
            isVertical: false,
            embedUrl: url,
            thumbUrl: null,
            originalUrl: url
        };
    }

    /* ======================================================================
       Smart Image Optimizer (Preserves Aspect Ratio & Keeps Size Under Limit)
       ====================================================================== */
    async processImageFile(file, maxDimension = 1400, quality = 0.85) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("Could not read image file"));
            reader.onload = (e) => {
                const rawDataUrl = e.target.result;
                const img = new Image();
                img.onerror = () => reject(new Error("Invalid image file"));
                img.onload = () => {
                    const origW = img.naturalWidth;
                    const origH = img.naturalHeight;

                    if (file.type === "image/gif" || (origW <= maxDimension && origH <= maxDimension && file.size < 380 * 1024)) {
                        resolve({
                            dataUrl: rawDataUrl,
                            width: origW,
                            height: origH,
                            mimeType: file.type || "image/jpeg"
                        });
                        return;
                    }

                    let targetW = origW;
                    let targetH = origH;
                    if (origW > maxDimension || origH > maxDimension) {
                        if (origW >= origH) {
                            targetW = maxDimension;
                            targetH = Math.round((origH * maxDimension) / origW);
                        } else {
                            targetH = maxDimension;
                            targetW = Math.round((origW * maxDimension) / origH);
                        }
                    }

                    const canvas = document.createElement("canvas");
                    canvas.width = targetW;
                    canvas.height = targetH;
                    const ctx = canvas.getContext("2d");
                    ctx.drawImage(img, 0, 0, targetW, targetH);

                    let outputMime = file.type === "image/png" ? "image/png" : "image/jpeg";
                    let compressed = outputMime === "image/png"
                        ? canvas.toDataURL("image/png")
                        : canvas.toDataURL("image/jpeg", quality);

                    // Prevent large PNGs from exceeding serverless payload limits
                    if (outputMime === "image/png" && compressed.length > 900 * 1024) {
                        const webpAttempt = canvas.toDataURL("image/webp", quality);
                        if (webpAttempt.startsWith("data:image/webp") && webpAttempt.length < compressed.length) {
                            outputMime = "image/webp";
                            compressed = webpAttempt;
                        } else {
                            outputMime = "image/jpeg";
                            compressed = canvas.toDataURL("image/jpeg", quality);
                        }
                    }

                    resolve({
                        dataUrl: compressed,
                        width: targetW,
                        height: targetH,
                        mimeType: outputMime
                    });
                };
                img.src = rawDataUrl;
            };
            reader.readAsDataURL(file);
        });
    }

    /* ======================================================================
       Portfolio Local IndexedDB Operations (Offline / Local Preview Fallback)
       ====================================================================== */
    async getAllPortfolio() {
        const db = await this.getDB();
        if (!db) return [];

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_PORTFOLIO, "readonly");
                const store = tx.objectStore(STORE_PORTFOLIO);
                const req = store.getAll();
                req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.id || 0) - (a.id || 0)));
                req.onerror = () => resolve([]);
            } catch (err) {
                console.error(err);
                resolve([]);
            }
        });
    }

    async addPortfolioItem(item) {
        const db = await this.getDB();
        if (!db) return null;

        return new Promise((resolve, reject) => {
            try {
                const tx = db.transaction(STORE_PORTFOLIO, "readwrite");
                const store = tx.objectStore(STORE_PORTFOLIO);
                const payload = {
                    ...item,
                    id: item.id ? Number(item.id) : Date.now(),
                    createdAt: item.createdAt || Date.now(),
                    updatedAt: Date.now()
                };
                const req = store.put(payload);
                req.onsuccess = () => resolve(payload.id);
                req.onerror = (e) => reject(e.target.error);
            } catch (err) {
                reject(err);
            }
        });
    }

    async getPortfolioItem(id) {
        const db = await this.getDB();
        if (!db) return null;

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_PORTFOLIO, "readonly");
                const store = tx.objectStore(STORE_PORTFOLIO);
                const req = store.get(Number(id));
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            } catch (err) {
                console.error(err);
                resolve(null);
            }
        });
    }

    async updatePortfolioItem(item) {
        const db = await this.getDB();
        if (!db) return false;

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_PORTFOLIO, "readwrite");
                const store = tx.objectStore(STORE_PORTFOLIO);
                const payload = {
                    ...item,
                    id: Number(item.id),
                    updatedAt: Date.now()
                };
                const req = store.put(payload);
                req.onsuccess = () => resolve(true);
                req.onerror = () => resolve(false);
            } catch (err) {
                console.error(err);
                resolve(false);
            }
        });
    }

    async deletePortfolioItem(id) {
        const db = await this.getDB();
        if (!db) return false;

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_PORTFOLIO, "readwrite");
                const store = tx.objectStore(STORE_PORTFOLIO);
                const req = store.delete(Number(id));
                req.onsuccess = () => resolve(true);
                req.onerror = () => resolve(false);
            } catch {
                resolve(false);
            }
        });
    }

    /* ======================================================================
       Settings & Security Key Operations
       ====================================================================== */
    async getSetting(key, defaultValue = null) {
        const db = await this.getDB();
        if (!db) {
            try {
                const raw = localStorage.getItem("msk_setting_" + key);
                return raw ? JSON.parse(raw) : defaultValue;
            } catch {
                return defaultValue;
            }
        }

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_SETTINGS, "readonly");
                const store = tx.objectStore(STORE_SETTINGS);
                const req = store.get(key);
                req.onsuccess = () => resolve(req.result ? req.result.value : defaultValue);
                req.onerror = () => resolve(defaultValue);
            } catch {
                resolve(defaultValue);
            }
        });
    }

    async setSetting(key, value) {
        try {
            localStorage.setItem("msk_setting_" + key, JSON.stringify(value));
            if (key !== "deletedCloudIds") {
                localStorage.setItem("msk_setting_ts_" + key, String(Date.now()));
            }
        } catch {
            // Ignore quota errors in localStorage
        }

        const db = await this.getDB();
        if (!db) return false;

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_SETTINGS, "readwrite");
                const store = tx.objectStore(STORE_SETTINGS);
                const req = store.put({ key, value });
                req.onsuccess = () => resolve(true);
                req.onerror = () => resolve(false);
            } catch {
                resolve(false);
            }
        });
    }

    async getEffectiveSecurityHash() {
        const cloud = await this.loadCloudSnapshot();
        if (cloud && cloud.backend === "supabase") {
            return cloud.securityKeyHash || null;
        }

        const localHash = localStorage.getItem(LOCAL_SEC_HASH_KEY);
        if (localHash) return localHash;

        const settingHash = await this.getSetting("securityKeyHash", null);
        if (settingHash) return settingHash;

        return (cloud && cloud.securityKeyHash) ? cloud.securityKeyHash : null;
    }

    async setSecurityHash(hashValue) {
        if (hashValue) {
            localStorage.setItem(LOCAL_SEC_HASH_KEY, hashValue);
        } else {
            localStorage.removeItem(LOCAL_SEC_HASH_KEY);
        }
        await this.setSetting("securityKeyHash", hashValue || null);
    }

    async pickLatestSetting(settingKey, cloudSnap = null, cloudField = null, defaultValue = null) {
        const cloudVal = (cloudSnap && cloudField) ? cloudSnap[cloudField] : null;

        // When Supabase is active, the cloud database is ALWAYS the single source of truth
        if (cloudSnap && cloudSnap.backend === "supabase") {
            return (cloudVal !== undefined && cloudVal !== null) ? cloudVal : defaultValue;
        }

        const localVal = await this.getSetting(settingKey, null);
        const localTs = Number(localStorage.getItem("msk_setting_ts_" + settingKey) || "0");
        const cloudTs = (cloudSnap && cloudSnap.updatedAt) ? Number(cloudSnap.updatedAt) : 0;

        if (cloudVal !== undefined && cloudVal !== null) {
            if (localVal === null || localVal === undefined || cloudTs >= localTs) {
                return cloudVal;
            }
        }
        return (localVal !== null && localVal !== undefined) ? localVal : defaultValue;
    }

    /* ======================================================================
       Live Cloud Snapshot Loader (Supabase API first -> static fallback)
       ====================================================================== */
    async loadCloudSnapshot(forceRefresh = false) {
        if (this._cloudCache && !forceRefresh) return this._cloudCache;

        if (window.location.protocol === "file:") {
            return null;
        }

        // 1. Primary: Live Supabase-backed /api/studio-data endpoint
        try {
            const apiRes = await fetch(`/api/studio-data?t=${Date.now()}`, { cache: "no-store" });
            if (apiRes.ok) {
                const apiData = await apiRes.json();
                if (apiData && (apiData.backend === "supabase" || Array.isArray(apiData.portfolioItems))) {
                    this._cloudCache = apiData;
                    return apiData;
                }
            }
        } catch (err) {
            console.warn("/api/studio-data skipped:", err);
        }

        // 2. Fallback: static studio-data.json (when running without Vercel API)
        try {
            const res = await fetch(`./studio-data.json?t=${Date.now()}`, { cache: "no-store" });
            if (res.ok) {
                const localSnapshot = await res.json();
                this._cloudCache = localSnapshot;
                return localSnapshot;
            }
        } catch (err) {
            console.warn("studio-data.json fetch skipped:", err);
        }

        return null;
    }

    async lookupOrderStatus(orderCode) {
        const clean = String(orderCode || "").trim();
        if (!clean) return null;

        if (window.location.protocol !== "file:") {
            try {
                const res = await fetch(`/api/studio-data?track=${encodeURIComponent(clean)}&t=${Date.now()}`, { cache: "no-store" });
                if (res.ok) {
                    const data = await res.json();
                    if (data && !data.offline) {
                        return data.found ? data.order : null;
                    }
                }
            } catch {}
        }

        const localList = (await this.getSetting("orderStatuses", [])) || [];
        return localList.find(o => String(o.orderCode || "").trim().toUpperCase() === clean.toUpperCase()) || null;
    }

    /* ======================================================================
       Supabase Server Sync Engine (/api/cloud-sync)
       ====================================================================== */
    async checkServerSync(force = false) {
        if (window.location.protocol === "file:") {
            this._serverSyncMeta = { available: false, mode: "file" };
            return this._serverSyncMeta;
        }
        if (this._serverSyncMeta && !force) return this._serverSyncMeta;

        try {
            const res = await fetch(`/api/cloud-sync?t=${Date.now()}`, { cache: "no-store" });
            if (res.ok) {
                const data = await res.json();
                this._serverSyncMeta = {
                    available: Boolean(data && data.available),
                    mode: data.mode || (data.available ? "supabase" : "not_configured"),
                    bucket: data.bucket || "msk-media"
                };
                return this._serverSyncMeta;
            }
        } catch {}

        this._serverSyncMeta = { available: false, mode: "offline" };
        return this._serverSyncMeta;
    }

    isCloudSyncConnected() {
        return Boolean(this._serverSyncMeta && this._serverSyncMeta.available);
    }

    async _postCloudAction(payload) {
        const res = await fetch("/api/cloud-sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.synced) {
            throw new Error(data.error || `Cloud sync failed (${res.status})`);
        }
        if (data.snapshot) {
            this._cloudCache = data.snapshot;
        }
        return data;
    }

    async savePortfolioItemToCloud(item) {
        const meta = await this.checkServerSync();
        if (!meta.available) {
            // Local fallback only
            const id = item.id ? await this.updatePortfolioItem(item) : await this.addPortfolioItem(item);
            return { synced: false, reason: "not_configured", id };
        }

        const data = await this._postCloudAction({
            action: "upsert_item",
            item
        });
        return { synced: true, item: data.item, snapshot: data.snapshot };
    }

    async deletePortfolioItemFromCloud(id) {
        const meta = await this.checkServerSync();
        await this.deletePortfolioItem(id);

        if (!meta.available) {
            await this.markCloudItemDeleted(id);
            return { synced: false, reason: "not_configured" };
        }

        const data = await this._postCloudAction({
            action: "delete_item",
            id: Number(id)
        });
        return { synced: true, snapshot: data.snapshot };
    }

    async saveSettingToCloud(key, value) {
        await this.setSetting(key, value);

        const meta = await this.checkServerSync();
        if (!meta.available) {
            return { synced: false, reason: "not_configured" };
        }

        const data = await this._postCloudAction({
            action: "save_setting",
            key,
            value
        });
        return { synced: true, value: data.value, snapshot: data.snapshot };
    }

    async syncAllToCloud() {
        const meta = await this.checkServerSync(true);
        if (!meta.available) {
            return { synced: false, reason: "not_configured" };
        }
        const data = await this._postCloudAction({ action: "sync_all" });
        return { synced: true, mode: "supabase", snapshot: data.snapshot };
    }

    async markCloudItemDeleted(id) {
        const deleted = (await this.getSetting("deletedCloudIds", [])) || [];
        if (!deleted.includes(Number(id))) {
            deleted.push(Number(id));
            await this.setSetting("deletedCloudIds", deleted);
        }
    }

    /* ======================================================================
       Export Updated data.js File (1-Click Manual Backup)
       ====================================================================== */
    async generateDataJsContent(overrideConfig = null, overrideItems = null) {
        const cloud = await this.loadCloudSnapshot();
        const customItems = overrideItems || (cloud && Array.isArray(cloud.portfolioItems) ? cloud.portfolioItems : await this.getAllPortfolio());
        const customConfig = overrideConfig || (cloud && cloud.customConfig) || (await this.getSetting("customConfig", {}));

        const baseConfig = typeof STUDIO_CONFIG !== "undefined" ? { ...STUDIO_CONFIG, ...customConfig } : customConfig;
        const baseDefaults = typeof PORTFOLIO_ITEMS !== "undefined" ? PORTFOLIO_ITEMS : [];
        const deletedSet = new Set(((cloud && cloud.deletedIds) || []).map(Number));

        const map = new Map();
        customItems.forEach(item => {
            if (!deletedSet.has(Number(item.id))) map.set(String(item.id), item);
        });
        baseDefaults.forEach(item => {
            if (!deletedSet.has(Number(item.id)) && !map.has(String(item.id))) {
                map.set(String(item.id), item);
            }
        });
        const mergedItems = Array.from(map.values());

        return `/**
 * MSK STUDIO - Configuration & Content Data
 * Updated via MSK Studio Admin Panel on ${new Date().toLocaleString()}
 */

const STUDIO_CONFIG = ${JSON.stringify(baseConfig, null, 4)};

const SERVICES_DATA = ${typeof SERVICES_DATA !== "undefined" ? JSON.stringify(SERVICES_DATA, null, 4) : "[]"};

const PORTFOLIO_ITEMS = ${JSON.stringify(mergedItems, null, 4)};

const ESTIMATOR_PRESETS = ${typeof ESTIMATOR_PRESETS !== "undefined" ? JSON.stringify(ESTIMATOR_PRESETS, null, 4) : "{}"};

const TESTIMONIALS_DATA = ${typeof TESTIMONIALS_DATA !== "undefined" ? JSON.stringify(TESTIMONIALS_DATA, null, 4) : "[]"};

const FAQS_DATA = ${typeof FAQS_DATA !== "undefined" ? JSON.stringify(FAQS_DATA, null, 4) : "[]"};
`;
    }
}

// Global instance
window.MSK_STORAGE = new MSKStorage();
