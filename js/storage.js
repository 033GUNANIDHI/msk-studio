/**
 * MSK STUDIO - Persistent Storage, Image Optimizer, Security Key & Cloud Sync Engine
 * Supports instant local IndexedDB storage + automatic GitHub Cloud Sync for Vercel/Render/Netlify.
 */

const MSK_DB_NAME = "MSK_Studio_Database";
const MSK_DB_VERSION = 1;
const STORE_PORTFOLIO = "portfolio_items";
const STORE_SETTINGS = "studio_settings";

const LOCAL_GITHUB_CFG_KEY = "msk_github_sync_cfg";
const LOCAL_SEC_HASH_KEY = "msk_admin_security_hash";

class MSKStorage {
    constructor() {
        this.db = null;
        this.readyPromise = this.initDB();
        this._cloudCache = null;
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
            } catch (e) {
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

        // YouTube watch, youtu.be, shorts, embed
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

        // Direct MP4 / WebM / MOV
        if (/\.(mp4|webm|mov)(\?.*)?$/i.test(url)) {
            return {
                provider: "mp4",
                isVertical: false,
                embedUrl: url,
                thumbUrl: null,
                originalUrl: url
            };
        }

        // Instagram Reel / Post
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
       Smart Image Optimizer (Preserves 100% True Aspect Ratio)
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

                    // Keep small GIFs or tiny images untouched
                    if (file.type === "image/gif" || (origW <= maxDimension && origH <= maxDimension && file.size < 380 * 1024)) {
                        resolve({
                            dataUrl: rawDataUrl,
                            width: origW,
                            height: origH,
                            mimeType: file.type || "image/jpeg"
                        });
                        return;
                    }

                    // Scale down proportionally while keeping exact natural aspect ratio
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

                    const outputMime = file.type === "image/png" ? "image/png" : "image/jpeg";
                    const compressed = outputMime === "image/png"
                        ? canvas.toDataURL("image/png")
                        : canvas.toDataURL("image/jpeg", quality);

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
       Portfolio Local IndexedDB Operations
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
            } catch (err) {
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
            } catch (err) {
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
            // Ignore quota errors on large logo strings in localStorage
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
            } catch (err) {
                resolve(false);
            }
        });
    }

    async getEffectiveSecurityHash() {
        const localHash = localStorage.getItem(LOCAL_SEC_HASH_KEY);
        if (localHash) return localHash;

        const settingHash = await this.getSetting("securityKeyHash", null);
        if (settingHash) return settingHash;

        const cloud = await this.loadCloudSnapshot();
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
        const localVal = await this.getSetting(settingKey, null);
        const cloudVal = (cloudSnap && cloudField) ? cloudSnap[cloudField] : null;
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
       Cross-Device Cloud Snapshot Loader (for all Client Browsers!)
       ====================================================================== */
    async loadCloudSnapshot(forceRefresh = false) {
        if (this._cloudCache && !forceRefresh) return this._cloudCache;

        // Skip fetch over file:// protocol cleanly
        if (window.location.protocol === "file:") {
            return null;
        }

        let localSnapshot = null;
        try {
            const res = await fetch(`./studio-data.json?t=${Date.now()}`, { cache: "no-store" });
            if (res.ok) {
                localSnapshot = await res.json();
            }
        } catch (err) {
            console.warn("studio-data.json fetch skipped:", err);
        }

        // If public cloud repo metadata exists, check raw.githubusercontent for instant pre-build updates
        const cloudPub = (localSnapshot && localSnapshot.cloudPublic) || this.getPublicGitHubPointer();
        if (cloudPub && cloudPub.owner && cloudPub.repo) {
            try {
                const branch = cloudPub.branch || "main";
                const rawUrl = `https://raw.githubusercontent.com/${cloudPub.owner}/${cloudPub.repo}/${branch}/studio-data.json?t=${Date.now()}`;
                const rawRes = await fetch(rawUrl, { cache: "no-store" });
                if (rawRes.ok) {
                    const rawSnapshot = await rawRes.json();
                    const localTime = (localSnapshot && localSnapshot.updatedAt) ? Number(localSnapshot.updatedAt) : 0;
                    const rawTime = rawSnapshot && rawSnapshot.updatedAt ? Number(rawSnapshot.updatedAt) : 0;
                    if (rawTime >= localTime) {
                        this._cloudCache = rawSnapshot;
                        return rawSnapshot;
                    }
                }
            } catch (err) {
                // Ignore network/rate errors and keep localSnapshot
            }
        }

        this._cloudCache = localSnapshot;
        return localSnapshot;
    }

    getPublicGitHubPointer() {
        const cfg = this.getGitHubConfig();
        if (cfg && cfg.owner && cfg.repo) {
            return { owner: cfg.owner, repo: cfg.repo, branch: cfg.branch || "main" };
        }
        return null;
    }

    /* ======================================================================
       GitHub Cloud Sync Engine (Publishes Uploads to Live Site for ALL Clients)
       ====================================================================== */
    getGitHubConfig() {
        try {
            const raw = localStorage.getItem(LOCAL_GITHUB_CFG_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    saveGitHubConfig(cfg) {
        if (!cfg || !cfg.repoSlug || !cfg.token) {
            localStorage.removeItem(LOCAL_GITHUB_CFG_KEY);
            return null;
        }
        const parts = cfg.repoSlug.replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").trim().split("/");
        const owner = parts[0] || "";
        const repo = parts[1] || "";
        const cleanCfg = {
            owner,
            repo,
            repoSlug: `${owner}/${repo}`,
            branch: (cfg.branch || "main").trim(),
            token: cfg.token.trim()
        };
        localStorage.setItem(LOCAL_GITHUB_CFG_KEY, JSON.stringify(cleanCfg));
        return cleanCfg;
    }

    async checkServerSync(force = false) {
        if (window.location.protocol === "file:") {
            this._serverSyncMeta = { available: false };
            return this._serverSyncMeta;
        }
        if (this._serverSyncMeta && !force) return this._serverSyncMeta;

        try {
            const res = await fetch(`/api/cloud-sync?t=${Date.now()}`, { cache: "no-store" });
            if (res.ok) {
                const data = await res.json();
                this._serverSyncMeta = {
                    available: Boolean(data && data.available),
                    repo: data.repo || "",
                    branch: data.branch || "main"
                };
                return this._serverSyncMeta;
            }
        } catch {}

        this._serverSyncMeta = { available: false };
        return this._serverSyncMeta;
    }

    isCloudSyncConnected() {
        if (this._serverSyncMeta && this._serverSyncMeta.available) return true;
        const cfg = this.getGitHubConfig();
        return Boolean(cfg && cfg.owner && cfg.repo && cfg.token);
    }

    async testGitHubConnection(cfg) {
        const clean = this.saveGitHubConfig(cfg);
        if (!clean || !clean.owner || !clean.repo) {
            throw new Error("Enter repo as username/repo-name (example: gunanidhi/msk-studio)");
        }
        const res = await fetch(`https://api.github.com/repos/${clean.owner}/${clean.repo}`, {
            headers: {
                Authorization: `Bearer ${clean.token}`,
                Accept: "application/vnd.github+json"
            }
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.message || `GitHub Error (${res.status}). Check repo name & token.`);
        }
        return await res.json();
    }

    _toUtf8Base64(str) {
        const bytes = new TextEncoder().encode(str);
        let binary = "";
        for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary);
    }

    async syncAllToCloud(commitMessage = "Update studio gallery and settings via Admin Panel") {
        const serverMeta = await this.checkServerSync();
        const cfg = this.getGitHubConfig();
        const hasClientToken = Boolean(cfg && cfg.owner && cfg.repo && cfg.token);

        if ((!serverMeta || !serverMeta.available) && !hasClientToken) {
            return { synced: false, reason: "not_configured" };
        }

        // Route via Vercel Server API (/api/cloud-sync) whenever GITHUB_TOKEN is in .env -> works on ALL phones!
        if (serverMeta && serverMeta.available) {
            const localItems = await this.getAllPortfolio();
            const deletedIds = (await this.getSetting("deletedCloudIds", [])) || [];
            const localLogo = await this.getSetting("customLogo", null);
            const localConfig = await this.getSetting("customConfig", null);
            const localOffer = await this.getSetting("offerBanner", null);
            const localBA = await this.getSetting("beforeAfter", null);
            const localReviews = await this.getSetting("customTestimonials", null);
            const securityKeyHash = await this.getEffectiveSecurityHash();

            const cloudSnap = (await this.loadCloudSnapshot(true)) || {};
            const mergedItemsMap = new Map();
            (cloudSnap.portfolioItems || []).forEach(it => {
                if (!deletedIds.includes(Number(it.id))) mergedItemsMap.set(Number(it.id), { ...it });
            });
            localItems.forEach(it => {
                if (!deletedIds.includes(Number(it.id))) mergedItemsMap.set(Number(it.id), { ...it });
            });
            const previewItems = Array.from(mergedItemsMap.values()).sort((a, b) => (b.id || 0) - (a.id || 0));
            const mergedConfig = { ...(cloudSnap.customConfig || {}), ...(localConfig || {}) };
            const dataJsContent = await this.generateDataJsContent(mergedConfig, previewItems);

            const apiRes = await fetch("/api/cloud-sync", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({
                    commitMessage,
                    portfolioItems: localItems,
                    deletedIds,
                    customLogo: localLogo,
                    customConfig: localConfig,
                    offerBanner: localOffer,
                    beforeAfter: localBA,
                    testimonials: Array.isArray(localReviews) ? localReviews : undefined,
                    securityKeyHash,
                    dataJsContent
                })
            });

            const apiData = await apiRes.json().catch(() => ({}));
            if (!apiRes.ok || !apiData.synced) {
                throw new Error(apiData.error || `Server Cloud Sync failed (${apiRes.status})`);
            }

            if (apiData.snapshot) {
                this._cloudCache = apiData.snapshot;
                // Update local IndexedDB URLs so assets aren't stored twice as huge base64
                for (const it of (apiData.snapshot.portfolioItems || [])) {
                    const existing = await this.getPortfolioItem(it.id);
                    if (existing) await this.updatePortfolioItem(it);
                }
                if (apiData.snapshot.offerBanner) await this.setSetting("offerBanner", apiData.snapshot.offerBanner);
                if (apiData.snapshot.beforeAfter) await this.setSetting("beforeAfter", apiData.snapshot.beforeAfter);
                if (Array.isArray(apiData.snapshot.testimonials)) await this.setSetting("customTestimonials", apiData.snapshot.testimonials);
                if (apiData.snapshot.customLogo) await this.setSetting("customLogo", apiData.snapshot.customLogo);
            }
            await this.setSetting("deletedCloudIds", []);
            return { synced: true, commitSha: apiData.commitSha, mode: "server" };
        }

        const headers = {
            Authorization: `Bearer ${cfg.token}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json"
        };
        const baseApi = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`;

        // 1. Read existing cloud snapshot + merge with local IndexedDB items
        const cloudSnap = (await this.loadCloudSnapshot(true)) || {};
        const localItems = await this.getAllPortfolio();
        const deletedIds = new Set((await this.getSetting("deletedCloudIds", [])) || []);

        // Merge cloud items and local items by id (local edits win)
        const itemMap = new Map();
        (cloudSnap.portfolioItems || []).forEach(it => {
            if (!deletedIds.has(Number(it.id))) {
                itemMap.set(Number(it.id), { ...it });
            }
        });
        localItems.forEach(it => {
            if (!deletedIds.has(Number(it.id))) {
                itemMap.set(Number(it.id), { ...it });
            }
        });

        const mergedCustomItems = Array.from(itemMap.values()).sort((a, b) => (b.id || 0) - (a.id || 0));

        // Helper to always fetch latest HEAD commit & base tree (no browser HTTP cache!)
        const fetchLatestHead = async () => {
            const refRes = await fetch(`${baseApi}/git/ref/heads/${cfg.branch}?t=${Date.now()}`, {
                headers,
                cache: "no-store"
            });
            if (!refRes.ok) {
                if (refRes.status === 409) {
                    throw new Error("GitHub repository is empty! Push your msk-studio files to GitHub first (git push -u origin main).");
                }
                if (refRes.status === 404) {
                    throw new Error(`Branch "${cfg.branch}" not found (or repo is still empty). Push your code to "${cfg.branch}" first.`);
                }
                if (refRes.status === 401 || refRes.status === 403) {
                    throw new Error("Token rejected or missing permission: enable Repository permissions -> Contents: Read and write.");
                }
                throw new Error(`Could not read GitHub branch (${refRes.status}). Check branch name and token permissions.`);
            }
            const refData = await refRes.json();
            const commitSha = refData.object.sha;

            const commitRes = await fetch(`${baseApi}/git/commits/${commitSha}?t=${Date.now()}`, {
                headers,
                cache: "no-store"
            });
            const commitData = await commitRes.json();
            return { commitSha, treeSha: commitData.tree.sha };
        };

        // 2. Also read latest studio-data.json straight from GitHub Contents API (bypasses CDN cache)
        let freshCloudSnap = cloudSnap;
        try {
            const snapApiRes = await fetch(`${baseApi}/contents/studio-data.json?ref=${cfg.branch}&t=${Date.now()}`, {
                headers,
                cache: "no-store"
            });
            if (snapApiRes.ok) {
                const snapFile = await snapApiRes.json();
                if (snapFile && snapFile.content) {
                    const decoded = new TextDecoder().decode(Uint8Array.from(atob(snapFile.content.replace(/\n/g, "")), c => c.charCodeAt(0)));
                    const parsed = JSON.parse(decoded);
                    if (parsed && (!freshCloudSnap.updatedAt || (parsed.updatedAt || 0) >= (freshCloudSnap.updatedAt || 0))) {
                        freshCloudSnap = parsed;
                        // Re-merge any cloud items we hadn't seen yet
                        (freshCloudSnap.portfolioItems || []).forEach(it => {
                            if (!deletedIds.has(Number(it.id)) && !itemMap.has(Number(it.id))) {
                                itemMap.set(Number(it.id), { ...it });
                            }
                        });
                    }
                }
            }
        } catch {
            // Keep cloudSnap fallback
        }

        const finalMergedItems = Array.from(itemMap.values()).sort((a, b) => (b.id || 0) - (a.id || 0));

        // Verify branch & token permissions before uploading blobs
        await fetchLatestHead();

        // Helper to create a Git blob on GitHub
        const createBlob = async (base64Content) => {
            const bRes = await fetch(`${baseApi}/git/blobs`, {
                method: "POST",
                headers,
                body: JSON.stringify({ content: base64Content, encoding: "base64" })
            });
            if (!bRes.ok) {
                const errJson = await bRes.json().catch(() => ({}));
                if (bRes.status === 403 || bRes.status === 401) {
                    throw new Error(`Write Permission Denied (${bRes.status}): Your GitHub Token needs "Contents: Read and write" (or "repo" scope on Classic Token). GitHub says: ${errJson.message || "Forbidden"}`);
                }
                throw new Error(`Failed uploading asset to GitHub (${bRes.status}): ${errJson.message || "Unknown error"}`);
            }
            const bData = await bRes.json();
            return bData.sha;
        };

        const treeEntries = [];

        // 3. Upload any base64 portfolio images into assets/uploads/ so JSON stays tiny & fast
        const cleanedItems = [];
        for (const item of finalMergedItems) {
            const copy = { ...item };
            if (copy.image && copy.image.startsWith("data:image/")) {
                const match = copy.image.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (match) {
                    const ext = match[1] === "png" ? "png" : match[1] === "gif" ? "gif" : "jpg";
                    const filePath = `assets/uploads/art_${copy.id}_${copy.updatedAt || copy.id}.${ext}`;
                    const blobSha = await createBlob(match[2]);
                    treeEntries.push({
                        path: filePath,
                        mode: "100644",
                        type: "blob",
                        sha: blobSha
                    });
                    copy.image = filePath;
                    copy.cloudUrl = `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/${filePath}`;
                    // Keep local IndexedDB item in sync too
                    await this.updatePortfolioItem(copy);
                }
            }
            cleanedItems.push(copy);
        }

        // 4. Upload custom logo if changed locally
        let finalCustomLogo = freshCloudSnap.customLogo || null;
        const localLogo = await this.getSetting("customLogo", null);
        if (localLogo && localLogo.startsWith("data:image/")) {
            const match = localLogo.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
            if (match) {
                const blobSha = await createBlob(match[2]);
                treeEntries.push({
                    path: "assets/images/logo.jpg",
                    mode: "100644",
                    type: "blob",
                    sha: blobSha
                });
                finalCustomLogo = `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/assets/images/logo.jpg?v=${Date.now()}`;
                await this.setSetting("customLogo", "assets/images/logo.jpg");
            }
        }

        // 5. Merge settings, offerBanner, beforeAfter, testimonials & security key hash
        const localConfig = await this.getSetting("customConfig", null);
        const mergedConfig = {
            ...(freshCloudSnap.customConfig || {}),
            ...(localConfig || {})
        };

        const localOffer = await this.getSetting("offerBanner", null);
        let mergedOffer = localOffer || freshCloudSnap.offerBanner || {
            enabled: false,
            badgeText: "LIMITED OFFER",
            headline: "Special Festive Discount on Custom LED Acrylic & Spotify Frames!",
            ctaText: "Try Live Mockup →",
            endDate: "",
            image: "",
            showPopup: true
        };
        if (mergedOffer) {
            mergedOffer = { ...mergedOffer };
            if (mergedOffer.image && mergedOffer.image.startsWith("data:image/")) {
                const m = mergedOffer.image.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : m[1] === "gif" ? "gif" : "jpg";
                    const p = `assets/uploads/offer_banner_${Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: p, mode: "100644", type: "blob", sha });
                    mergedOffer.image = p;
                    mergedOffer.cloudUrl = `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/${p}`;
                    await this.setSetting("offerBanner", mergedOffer);
                }
            }
        }

        // Handle Before/After slider uploads cleanly
        const localBA = await this.getSetting("beforeAfter", null);
        let mergedBA = localBA || freshCloudSnap.beforeAfter || null;
        if (mergedBA) {
            mergedBA = { ...mergedBA };
            if (mergedBA.beforeImage && mergedBA.beforeImage.startsWith("data:image/")) {
                const m = mergedBA.beforeImage.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : "jpg";
                    const p = `assets/uploads/slider_before_${Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: p, mode: "100644", type: "blob", sha });
                    mergedBA.beforeImage = p;
                    mergedBA.beforeCloudUrl = `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/${p}`;
                }
            }
            if (mergedBA.afterImage && mergedBA.afterImage.startsWith("data:image/")) {
                const m = mergedBA.afterImage.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : "jpg";
                    const p = `assets/uploads/slider_after_${Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: p, mode: "100644", type: "blob", sha });
                    mergedBA.afterImage = p;
                    mergedBA.afterCloudUrl = `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/${p}`;
                }
            }
            await this.setSetting("beforeAfter", mergedBA);
        }

        // Handle custom Testimonials / Reviews
        const localReviews = await this.getSetting("customTestimonials", null);
        let mergedReviews = Array.isArray(localReviews)
            ? localReviews
            : (Array.isArray(freshCloudSnap.testimonials) ? freshCloudSnap.testimonials : []);
        mergedReviews = await Promise.all(mergedReviews.map(async (rev) => {
            const copy = { ...rev };
            if (copy.avatar && copy.avatar.startsWith("data:image/")) {
                const m = copy.avatar.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : "jpg";
                    const p = `assets/uploads/rev_${copy.id || Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: p, mode: "100644", type: "blob", sha });
                    copy.avatar = p;
                    copy.cloudUrl = `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/${p}`;
                }
            }
            return copy;
        }));
        if (Array.isArray(localReviews)) {
            await this.setSetting("customTestimonials", mergedReviews);
        }

        const securityKeyHash = await this.getEffectiveSecurityHash();

        const snapshotPayload = {
            version: 1,
            updatedAt: Date.now(),
            securityKeyHash: securityKeyHash || null,
            cloudPublic: {
                owner: cfg.owner,
                repo: cfg.repo,
                branch: cfg.branch
            },
            customLogo: finalCustomLogo,
            customConfig: mergedConfig,
            offerBanner: mergedOffer,
            beforeAfter: mergedBA,
            testimonials: mergedReviews,
            portfolioItems: cleanedItems
        };

        // 6. Add studio-data.json and js/data.js to the same atomic commit
        const jsonBlobSha = await createBlob(this._toUtf8Base64(JSON.stringify(snapshotPayload, null, 2)));
        treeEntries.push({
            path: "studio-data.json",
            mode: "100644",
            type: "blob",
            sha: jsonBlobSha
        });

        const dataJsStr = await this.generateDataJsContent(mergedConfig, cleanedItems);
        const dataJsSha = await createBlob(this._toUtf8Base64(dataJsStr));
        treeEntries.push({
            path: "js/data.js",
            mode: "100644",
            type: "blob",
            sha: dataJsSha
        });

        // 7. Create Tree -> Commit -> Update Branch Ref (with automatic retry on 422 non-fast-forward)
        let newCommitData = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            const { commitSha, treeSha } = await fetchLatestHead();

            const treeRes = await fetch(`${baseApi}/git/trees`, {
                method: "POST",
                headers,
                body: JSON.stringify({ base_tree: treeSha, tree: treeEntries })
            });
            if (!treeRes.ok) {
                const errJson = await treeRes.json().catch(() => ({}));
                throw new Error(`Failed creating GitHub tree (${treeRes.status}): ${errJson.message || "Unknown error"}`);
            }
            const treeData = await treeRes.json();

            const newCommitRes = await fetch(`${baseApi}/git/commits`, {
                method: "POST",
                headers,
                body: JSON.stringify({
                    message: commitMessage,
                    tree: treeData.sha,
                    parents: [commitSha]
                })
            });
            if (!newCommitRes.ok) {
                const errJson = await newCommitRes.json().catch(() => ({}));
                throw new Error(`Failed creating GitHub commit (${newCommitRes.status}): ${errJson.message || "Unknown error"}`);
            }
            newCommitData = await newCommitRes.json();

            const updateRefRes = await fetch(`${baseApi}/git/refs/heads/${cfg.branch}`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({ sha: newCommitData.sha })
            });

            if (updateRefRes.ok) {
                break;
            }

            if (updateRefRes.status === 422 && attempt < 2) {
                // Concurrent update landed mid-sync; loop fetches newest HEAD and retries cleanly
                continue;
            }

            const errJson = await updateRefRes.json().catch(() => ({}));
            throw new Error(`Failed updating GitHub branch (${updateRefRes.status}): ${errJson.message || "Unknown error"}`);
        }

        await this.setSetting("deletedCloudIds", []);
        this._cloudCache = snapshotPayload;
        return { synced: true, commitSha: newCommitData.sha };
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
        const customItems = overrideItems || (await this.getAllPortfolio());
        const customConfig = overrideConfig || (await this.getSetting("customConfig", {}));

        const baseConfig = typeof STUDIO_CONFIG !== "undefined" ? { ...STUDIO_CONFIG, ...customConfig } : customConfig;
        const baseDefaults = typeof PORTFOLIO_ITEMS !== "undefined" ? PORTFOLIO_ITEMS : [];

        // Deduplicate by id
        const map = new Map();
        customItems.forEach(item => map.set(String(item.id), item));
        baseDefaults.forEach(item => {
            if (!map.has(String(item.id))) map.set(String(item.id), item);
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
