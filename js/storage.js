/**
 * MSK STUDIO - Persistent Storage Engine (IndexedDB + LocalStorage)
 * Handles client-side uploads, image storage, logo updates, and data.js export.
 */

const MSK_DB_NAME = "MSK_Studio_Database";
const MSK_DB_VERSION = 1;
const STORE_PORTFOLIO = "portfolio_items";
const STORE_SETTINGS = "studio_settings";

class MSKStorage {
    constructor() {
        this.db = null;
        this.readyPromise = this.initDB();
    }

    initDB() {
        return new Promise((resolve, reject) => {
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
                resolve(null); // Fallback gracefully
            };
        });
    }

    async getDB() {
        if (!this.db) {
            await this.readyPromise;
        }
        return this.db;
    }

    /* --- Portfolio Operations --- */
    async getAllPortfolio() {
        const db = await this.getDB();
        if (!db) return [];

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_PORTFOLIO, "readonly");
                const store = tx.objectStore(STORE_PORTFOLIO);
                const req = store.getAll();
                req.onsuccess = () => resolve(req.result || []);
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
                const req = store.add({
                    ...item,
                    createdAt: Date.now()
                });
                req.onsuccess = (e) => resolve(e.target.result);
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
                // Ensure id is number if numeric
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

    /* --- Settings & Logo Operations --- */
    async getSetting(key, defaultValue = null) {
        const db = await this.getDB();
        if (!db) return defaultValue;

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

    /* --- Export Updated data.js File --- */
    async generateDataJsContent() {
        const customItems = await this.getAllPortfolio();
        const customConfig = await this.getSetting("customConfig", {});
        
        // Merge with existing defaults
        const baseConfig = typeof STUDIO_CONFIG !== "undefined" ? { ...STUDIO_CONFIG, ...customConfig } : customConfig;
        const baseDefaults = typeof PORTFOLIO_ITEMS !== "undefined" ? PORTFOLIO_ITEMS : [];
        const mergedItems = [...customItems, ...baseDefaults];

        return `/**
 * MSK STUDIO - Auto-Generated Configuration & Portfolio Data
 * Generated via MSK Studio Admin Panel on ${new Date().toLocaleString()}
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
