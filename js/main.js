/**
 * MSK STUDIO - Interactive Features & Dynamic Engine
 */

let ACTIVE_STUDIO_CONFIG = typeof STUDIO_CONFIG !== "undefined" ? { ...STUDIO_CONFIG } : {};
let CLOUD_SNAPSHOT_REF = null;
let ACTIVE_SERVICES_DATA = typeof SERVICES_DATA !== "undefined" ? SERVICES_DATA.map(s => ({ ...s })) : [];
let ACTIVE_ESTIMATOR_PRESETS = typeof ESTIMATOR_PRESETS !== "undefined" ? JSON.parse(JSON.stringify(ESTIMATOR_PRESETS)) : {};
let ACTIVE_PROMO_COUPONS = [];
let WISHLIST_IDS = new Set();

try {
    const savedWish = JSON.parse(localStorage.getItem("msk_wishlist_ids") || "[]");
    if (Array.isArray(savedWish)) savedWish.forEach(id => WISHLIST_IDS.add(String(id)));
} catch {}

function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

document.addEventListener("DOMContentLoaded", async () => {
    initHeader();
    initParticleCanvas();
    initTypewriter();
    await initStudioConfigLinks();
    await applyCustomServicesAndPricing(CLOUD_SNAPSHOT_REF);
    initServices();
    await initWinterFestiveEffects(CLOUD_SNAPSHOT_REF);
    await initPromoOfferBanner(CLOUD_SNAPSHOT_REF);
    await applyDynamicBeforeAfter(CLOUD_SNAPSHOT_REF);
    initBeforeAfterSlider();
    initFrameMockupStudio();
    await initPortfolio();
    initWishlistModal();
    initHeroSlideshow();
    initPriceEstimator();
    await initTestimonials(CLOUD_SNAPSHOT_REF);
    initFaqAccordion();
    initOrderTracker();
    initLightbox();
    initInquiryForm();
    initTiltEffect();
    initPwaAndUxPolish();
});

async function applyCustomServicesAndPricing(cloudSnap = null) {
    let customSvc = null;
    let coupons = [];
    if (window.MSK_STORAGE) {
        try {
            customSvc = await window.MSK_STORAGE.pickLatestSetting("customServices", cloudSnap, "customServices", null);
            coupons = await window.MSK_STORAGE.pickLatestSetting("promoCoupons", cloudSnap, "promoCoupons", []);
        } catch {}
    }

    if (customSvc && typeof customSvc === "object") {
        if (Array.isArray(customSvc.services)) {
            const overrideMap = new Map(customSvc.services.map(s => [s.id, s]));
            ACTIVE_SERVICES_DATA = ACTIVE_SERVICES_DATA.map(svc => {
                const ov = overrideMap.get(svc.id);
                return ov ? { ...svc, ...ov } : svc;
            });
        }
        if (customSvc.estimatorPresets && typeof customSvc.estimatorPresets === "object") {
            Object.keys(customSvc.estimatorPresets).forEach(k => {
                if (ACTIVE_ESTIMATOR_PRESETS[k]) {
                    ACTIVE_ESTIMATOR_PRESETS[k] = {
                        ...ACTIVE_ESTIMATOR_PRESETS[k],
                        ...customSvc.estimatorPresets[k]
                    };
                }
            });
        }
    }

    ACTIVE_PROMO_COUPONS = Array.isArray(coupons) ? coupons : [];
}

function evaluateCoupon(rawCode, subtotal) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) return { valid: false, message: "Enter a coupon code first." };
    const coupon = ACTIVE_PROMO_COUPONS.find(c => String(c.code || "").trim().toUpperCase() === code && c.active !== false);
    if (!coupon) {
        return { valid: false, message: "Invalid or expired coupon code." };
    }
    const minOrder = Number(coupon.minOrder) || 0;
    if (subtotal < minOrder) {
        return { valid: false, message: `Minimum order ₹${minOrder.toLocaleString("en-IN")} required for ${code}.` };
    }
    const val = Number(coupon.value) || 0;
    let discount = coupon.discountType === "flat" ? val : Math.round((subtotal * val) / 100);
    discount = Math.max(0, Math.min(subtotal, discount));
    const desc = coupon.discountType === "flat" ? `₹${val} OFF` : `${val}% OFF`;
    return {
        valid: true,
        code,
        discount,
        finalTotal: Math.max(0, subtotal - discount),
        message: `✓ ${code} applied (${desc} • Saved ₹${discount.toLocaleString("en-IN")})`
    };
}

/* ==========================================================================
   1. Setup Links & Info from Cloud + Local + STUDIO_CONFIG
   ========================================================================== */
async function initStudioConfigLinks() {
    let cloudSnap = null;
    let customConfig = {};
    let customLogo = null;

    if (window.MSK_STORAGE) {
        try {
            cloudSnap = await window.MSK_STORAGE.loadCloudSnapshot();
            CLOUD_SNAPSHOT_REF = cloudSnap;
        } catch (e) {
            console.warn("Cloud snapshot skipped:", e);
        }

        const latestConfig = (await window.MSK_STORAGE.pickLatestSetting("customConfig", cloudSnap, "customConfig", {})) || {};
        customConfig = {
            ...((cloudSnap && cloudSnap.customConfig) || {}),
            ...latestConfig
        };

        customLogo = await window.MSK_STORAGE.pickLatestSetting("customLogo", cloudSnap, "customLogo", null);
        if (customLogo) {
            const logoImgs = document.querySelectorAll("#siteHeaderLogo, #siteFooterLogo");
            logoImgs.forEach(img => { img.src = customLogo; });
        }
    }

    ACTIVE_STUDIO_CONFIG = {
        ...(typeof STUDIO_CONFIG !== "undefined" ? STUDIO_CONFIG : {}),
        ...customConfig
    };

    // Replace WhatsApp links
    const whatsappElements = document.querySelectorAll(".dynamic-whatsapp-link");
    const waUrl = `https://wa.me/${ACTIVE_STUDIO_CONFIG.whatsappNumber}?text=${encodeURIComponent("Vanakkam MSK Studio! I saw your website and would like to inquire about your design services.")}`;
    
    whatsappElements.forEach(el => {
        el.href = waUrl;
        el.target = "_blank";
        el.rel = "noopener noreferrer";
    });

    // Replace Instagram links & handle
    const instaElements = document.querySelectorAll(".dynamic-insta-link");
    instaElements.forEach(el => {
        el.href = ACTIVE_STUDIO_CONFIG.instagramUrl;
        el.target = "_blank";
        el.rel = "noopener noreferrer";
    });
    document.querySelectorAll(".dynamic-insta-handle").forEach(el => {
        el.textContent = ACTIVE_STUDIO_CONFIG.instagramHandle || "@__msk__studio__";
    });

    // Replace phone & location displays
    const phoneDisplayElements = document.querySelectorAll(".dynamic-phone-display");
    phoneDisplayElements.forEach(el => {
        el.textContent = `${ACTIVE_STUDIO_CONFIG.defaultPhoneDisplay} (Fastest Response)`;
    });
    document.querySelectorAll(".dynamic-location-display").forEach(el => {
        if (ACTIVE_STUDIO_CONFIG.location) {
            el.textContent = ACTIVE_STUDIO_CONFIG.location;
        }
    });

    // Dynamic stats
    const statsContainer = document.getElementById("heroStatsRow");
    if (statsContainer && ACTIVE_STUDIO_CONFIG.stats) {
        statsContainer.innerHTML = ACTIVE_STUDIO_CONFIG.stats.map(s => `
            <div class="stat-item">
                <h3>${s.value}</h3>
                <p>${s.label}</p>
            </div>
        `).join("");
    }
}

/* ==========================================================================
   2. Sticky Navigation & Mobile Drawer
   ========================================================================== */
function initHeader() {
    const header = document.querySelector(".site-header");
    const toggleBtn = document.querySelector(".mobile-toggle");
    const navLinks = document.querySelector(".nav-links");
    const links = document.querySelectorAll(".nav-link");

    window.addEventListener("scroll", () => {
        if (window.scrollY > 40) {
            header.classList.add("scrolled");
        } else {
            header.classList.remove("scrolled");
        }
    });

    if (toggleBtn && navLinks) {
        toggleBtn.addEventListener("click", () => {
            toggleBtn.classList.toggle("active");
            navLinks.classList.toggle("active");
        });

        links.forEach(link => {
            link.addEventListener("click", () => {
                toggleBtn.classList.remove("active");
                navLinks.classList.remove("active");
            });
        });
    }
}

/* ==========================================================================
   3. Ambient Particle Canvas Animation
   ========================================================================== */
function initParticleCanvas() {
    const canvas = document.getElementById("particlesCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    window.addEventListener("resize", () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    });

    const particles = [];
    const count = Math.min(width > 768 ? 45 : 20, 50);

    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: Math.random() * 2 + 0.8,
            speedX: (Math.random() - 0.5) * 0.45,
            speedY: (Math.random() - 0.5) * 0.45,
            alpha: Math.random() * 0.35 + 0.15,
            hue: Math.random() > 0.45 ? 349 : 40 // Royal Wine Burgundy (#770014) or Xanthous Yellow (#F8B739)
        });
    }

    let mouse = { x: null, y: null };
    window.addEventListener("mousemove", (e) => {
        mouse.x = e.x;
        mouse.y = e.y;
    });

    function draw() {
        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];

            p.x += p.speedX;
            p.y += p.speedY;

            if (p.x < 0) p.x = width;
            if (p.x > width) p.x = 0;
            if (p.y < 0) p.y = height;
            if (p.y > height) p.y = 0;

            // Connect nearby particles
            for (let j = i + 1; j < particles.length; j++) {
                const p2 = particles[j];
                const dx = p.x - p2.x;
                const dy = p.y - p2.y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < 110) {
                    ctx.beginPath();
                    ctx.strokeStyle = `hsla(${p.hue}, 85%, 45%, ${0.12 * (1 - dist / 110)})`;
                    ctx.lineWidth = 0.7;
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            }

            // Draw particle glow
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = `hsla(${p.hue}, 85%, 45%, ${p.alpha})`;
            ctx.fill();
        }

        requestAnimationFrame(draw);
    }

    draw();
}

/* ==========================================================================
   4. Hero Typewriter Cycling Words
   ========================================================================== */
function initTypewriter() {
    const el = document.getElementById("typewriterText");
    if (!el) return;

    const words = [
        "Customized Photo Frames",
        "Cinematic Video Editing",
        "AI Visuals & Avatars",
        "Movie & Event Posters",
        "Grand Flex Banners",
        "Imaginary Digital Art"
    ];

    let wordIndex = 0;
    let charIndex = 0;
    let isDeleting = false;
    let speed = 90;

    function type() {
        const currentWord = words[wordIndex];
        
        if (isDeleting) {
            el.textContent = currentWord.substring(0, charIndex - 1);
            charIndex--;
            speed = 45;
        } else {
            el.textContent = currentWord.substring(0, charIndex + 1);
            charIndex++;
            speed = 90;
        }

        if (!isDeleting && charIndex === currentWord.length) {
            speed = 1800; // Pause at end of word
            isDeleting = true;
        } else if (isDeleting && charIndex === 0) {
            isDeleting = false;
            wordIndex = (wordIndex + 1) % words.length;
            speed = 400;
        }

        setTimeout(type, speed);
    }

    type();
}

/* ==========================================================================
   5. Render Services Section
   ========================================================================== */
function initServices() {
    const container = document.getElementById("servicesGrid");
    if (!container || !ACTIVE_SERVICES_DATA.length) return;

    const iconMap = {
        frame: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
        layout: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>`,
        maximize: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`,
        cpu: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>`,
        palette: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
        film: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/></svg>`
    };

    const checkIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;

    container.innerHTML = ACTIVE_SERVICES_DATA.map(s => `
        <div class="service-card" data-service-id="${escapeHtml(s.id)}">
            <div class="service-card-top">
                <div class="service-header-row">
                    <div class="service-icon-wrap">${iconMap[s.icon] || iconMap.frame}</div>
                    <span class="service-badge">${escapeHtml(s.badge)}</span>
                </div>
                <h3 class="service-title">${escapeHtml(s.title)}</h3>
                <p class="service-desc">${escapeHtml(s.desc)}</p>
                <ul class="service-highlights">
                    ${(s.highlights || []).map(h => `<li>${checkIcon} ${escapeHtml(h)}</li>`).join("")}
                </ul>
            </div>
            <div class="service-footer">
                <div class="price-tag">
                    <span class="price-label">Starts From</span>
                    <span class="price-val">${escapeHtml(s.startingPrice)}</span>
                </div>
                <button class="btn btn-secondary btn-sm" onclick="selectServiceForCalculator('${escapeHtml(s.id)}')">
                    Calculate & Order →
                </button>
            </div>
        </div>
    `).join("");
}

/* ==========================================================================
   6. Interactive Before & After Slider
   ========================================================================== */
function initBeforeAfterSlider() {
    const container = document.getElementById("comparisonContainer");
    const afterLayer = document.getElementById("comparisonAfterLayer");
    const handle = document.getElementById("comparisonHandle");
    const afterImg = document.getElementById("comparisonAfterImg");

    if (!container || !afterLayer || !handle) return;

    let isDragging = false;

    function updateSlider(x) {
        const rect = container.getBoundingClientRect();
        let posX = x - rect.left;
        if (posX < 0) posX = 0;
        if (posX > rect.width) posX = rect.width;

        const percentage = (posX / rect.width) * 100;
        afterLayer.style.width = `${percentage}%`;
        handle.style.left = `${percentage}%`;

        if (afterImg) {
            afterImg.style.width = `${rect.width}px`;
        }
    }

    // Set initial matching width on resize
    function syncImageWidth() {
        const rect = container.getBoundingClientRect();
        if (afterImg) {
            afterImg.style.width = `${rect.width}px`;
        }
    }
    window.addEventListener("resize", syncImageWidth);
    syncImageWidth();

    // Mouse events
    container.addEventListener("mousedown", (e) => {
        isDragging = true;
        updateSlider(e.clientX);
    });

    window.addEventListener("mouseup", () => {
        isDragging = false;
    });

    window.addEventListener("mousemove", (e) => {
        if (!isDragging) return;
        updateSlider(e.clientX);
    });

    // Touch events for mobile
    container.addEventListener("touchstart", (e) => {
        isDragging = true;
        updateSlider(e.touches[0].clientX);
    }, { passive: true });

    window.addEventListener("touchend", () => {
        isDragging = false;
    });

    window.addEventListener("touchmove", (e) => {
        if (!isDragging) return;
        updateSlider(e.touches[0].clientX);
    }, { passive: true });
}

/* ==========================================================================
   7. Portfolio Filter & Render (with 6-Grid Pagination & Dynamic Uploads)
   ========================================================================== */
let CURRENT_ALL_PORTFOLIO = [];
let currentPortfolioPage = 1;
const PORTFOLIO_PAGE_SIZE = 6;
let currentFilterCategory = "all";

async function initPortfolio() {
    const filterNav = document.getElementById("portfolioFilterNav");
    const grid = document.getElementById("portfolioGrid");
    const paginationContainer = document.getElementById("portfolioPagination");
    if (!grid) return;

    // Load custom uploads from Supabase Cloud Snapshot (authoritative) or local IndexedDB fallback
    let cloudSnap = CLOUD_SNAPSHOT_REF;
    let cloudItems = [];
    let localItems = [];
    let deletedIds = new Set();
    let isSupabaseBackend = false;

    if (window.MSK_STORAGE) {
        try {
            if (!cloudSnap) {
                cloudSnap = await window.MSK_STORAGE.loadCloudSnapshot();
                CLOUD_SNAPSHOT_REF = cloudSnap;
            }
            if (cloudSnap && cloudSnap.backend === "supabase") {
                isSupabaseBackend = true;
                cloudItems = Array.isArray(cloudSnap.portfolioItems) ? cloudSnap.portfolioItems : [];
                deletedIds = new Set((cloudSnap.deletedIds || []).map(Number));
            } else {
                if (cloudSnap && Array.isArray(cloudSnap.portfolioItems)) {
                    cloudItems = cloudSnap.portfolioItems;
                }
                localItems = await window.MSK_STORAGE.getAllPortfolio();
                const delList = (await window.MSK_STORAGE.getSetting("deletedCloudIds", [])) || [];
                deletedIds = new Set(delList.map(Number));
            }
        } catch (e) {
            console.warn("Storage load:", e);
        }
    }

    const defaultItems = typeof PORTFOLIO_ITEMS !== "undefined" ? PORTFOLIO_ITEMS : [];

    // Deduplicate: When Supabase is active, Cloud is single source of truth; otherwise Local > Cloud > Presets
    const mergedMap = new Map();
    if (!isSupabaseBackend) {
        localItems.forEach(item => {
            if (!deletedIds.has(Number(item.id))) {
                mergedMap.set(String(item.id), { ...item, isCustom: true });
            }
        });
    }
    cloudItems.forEach(item => {
        const key = String(item.id);
        if (!deletedIds.has(Number(item.id)) && !mergedMap.has(key)) {
            mergedMap.set(key, { ...item, isCustom: true });
        }
    });
    defaultItems.forEach(item => {
        const key = String(item.id);
        if (!deletedIds.has(Number(item.id)) && !mergedMap.has(key)) {
            mergedMap.set(key, { ...item, isCustom: false });
        }
    });

    CURRENT_ALL_PORTFOLIO = Array.from(mergedMap.values());

    let currentSearchQuery = "";
    const searchInput = document.getElementById("portfolioSearchInput");
    const searchClear = document.getElementById("portfolioSearchClear");

    function renderItems(filter = "all", page = 1) {
        currentFilterCategory = filter;
        currentPortfolioPage = page;

        const q = currentSearchQuery.trim().toLowerCase();
        const filtered = CURRENT_ALL_PORTFOLIO.filter(item => {
            const catMatch = filter === "all" || item.category === filter;
            if (!catMatch) return false;
            if (!q) return true;
            const hay = `${item.title || ""} ${item.tag || ""} ${item.badge || ""} ${item.subtitle || ""} ${item.category || ""}`.toLowerCase();
            return hay.includes(q);
        });

        if (filtered.length === 0) {
            grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 3.5rem 1.5rem; background: #FFFFFF; border: 2px dashed rgba(119,0,20,0.18); border-radius: 18px;">
                <h4 style="color: var(--color-burgundy); font-size: 1.25rem; margin-bottom: 0.5rem;">${q ? "No matching artworks found" : "No artworks in this category yet"}</h4>
                <p style="color: var(--text-muted); font-size: 0.92rem; margin-bottom: 1.2rem;">${q ? "Try searching another keyword like A3, Flex, Frame, or clear search." : "Upload your customized frames, posters, or flex designs via the Admin Panel!"}</p>
                ${q ? `<button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('portfolioSearchClear').click()">Clear Search</button>` : `<a href="admin.html" class="btn btn-secondary btn-sm">Open Admin Panel ⚙️</a>`}
            </div>`;
            if (paginationContainer) paginationContainer.innerHTML = "";
            return;
        }

        const totalPages = Math.ceil(filtered.length / PORTFOLIO_PAGE_SIZE) || 1;
        if (currentPortfolioPage > totalPages) currentPortfolioPage = 1;

        // Slice strictly to 6 items per view
        const startIdx = (currentPortfolioPage - 1) * PORTFOLIO_PAGE_SIZE;
        const pageItems = filtered.slice(startIdx, startIdx + PORTFOLIO_PAGE_SIZE);

        grid.innerHTML = pageItems.map(item => {
            const isVideo = Boolean(item.videoUrl || item.mediaType === "video");
            const thumbSrc = item.image || (isVideo && window.MSK_STORAGE ? (window.MSK_STORAGE.parseVideoUrl(item.videoUrl)?.thumbUrl || "assets/images/logo.jpg") : "assets/images/logo.jpg");
            const safeTitle = escapeHtml(item.title);
            const safeSub = escapeHtml(item.subtitle || "");
            const safeTag = escapeHtml(item.tag || "MSK Art");
            const safeBadge = escapeHtml(isVideo ? "▶ VIDEO" : (item.badge || "Featured"));
            const isSaved = WISHLIST_IDS.has(String(item.id));
            return `
            <div class="portfolio-item ${item.ratio ? 'ratio-' + item.ratio : 'ratio-auto'}" onclick="openLightbox('${escapeHtml(item.id)}')">
                <div class="portfolio-img-wrap ${item.ratio ? 'ratio-' + item.ratio : 'ratio-auto'}">
                    <img src="${escapeHtml(thumbSrc)}" ${item.cloudUrl ? `onerror="if(this.src !== '${escapeHtml(item.cloudUrl)}') this.src='${escapeHtml(item.cloudUrl)}';"` : ''} alt="${safeTitle}" loading="lazy">
                    <span class="portfolio-tag-pill">${safeTag}</span>
                    <span class="portfolio-badge-pill">${safeBadge}</span>
                    <button type="button" class="wishlist-card-btn ${isSaved ? 'saved' : ''}" onclick="toggleWishlistItem('${escapeHtml(item.id)}', event)" aria-label="Save to shortlist" title="${isSaved ? 'Remove from shortlist' : 'Save to shortlist'}">
                        ${isSaved ? '♥' : '♡'}
                    </button>
                    ${isVideo ? `<div class="portfolio-play-center" aria-hidden="true"><span>▶</span></div>` : ''}
                    <div class="portfolio-overlay">
                        <h4 class="portfolio-title">${safeTitle}</h4>
                        <p class="portfolio-subtitle">${safeSub}</p>
                        <div class="portfolio-actions">
                            <span class="btn btn-secondary btn-sm" style="font-size: 0.8rem; padding: 0.45rem 1rem;">${isVideo ? 'Play Video ▶' : 'Full View 🔍'}</span>
                        </div>
                    </div>
                </div>
                <div class="portfolio-card-meta">
                    <div class="portfolio-card-meta-text">
                        <h4 class="portfolio-card-meta-title">${safeTitle}</h4>
                        <p class="portfolio-card-meta-sub">${escapeHtml(item.subtitle || item.tag || "MSK Studio Creation")}</p>
                    </div>
                    <span class="portfolio-card-zoom-pill" aria-hidden="true">${isVideo ? '▶' : '🔍'}</span>
                </div>
            </div>
            `;
        }).join("");

        // Render Pagination
        if (paginationContainer) {
            if (totalPages > 1) {
                let pagesHtml = "";
                for (let i = 1; i <= totalPages; i++) {
                    pagesHtml += `<button class="pagination-btn ${i === currentPortfolioPage ? 'active' : ''}" onclick="goToPortfolioPage(${i})">${i}</button>`;
                }

                paginationContainer.innerHTML = `
                    <div class="pagination-wrapper">
                        <button class="pagination-nav-btn" ${currentPortfolioPage === 1 ? 'disabled' : ''} onclick="goToPortfolioPage(${currentPortfolioPage - 1})">
                            ❮ Prev
                        </button>
                        <div class="pagination-numbers">
                            ${pagesHtml}
                        </div>
                        <button class="pagination-nav-btn" ${currentPortfolioPage === totalPages ? 'disabled' : ''} onclick="goToPortfolioPage(${currentPortfolioPage + 1})">
                            Next ❯
                        </button>
                    </div>
                    <p class="pagination-info">Showing ${startIdx + 1} - ${Math.min(startIdx + PORTFOLIO_PAGE_SIZE, filtered.length)} of ${filtered.length} Artworks (Page ${currentPortfolioPage} of ${totalPages})</p>
                `;
            } else {
                paginationContainer.innerHTML = "";
            }
        }
    }

    window.goToPortfolioPage = function(page) {
        renderItems(currentFilterCategory, page);
        const section = document.getElementById("portfolio");
        if (section) {
            section.scrollIntoView({ behavior: "smooth" });
        }
    };

    renderItems("all", 1);
    window.rerenderCurrentPortfolio = () => renderItems(currentFilterCategory, currentPortfolioPage);

    if (searchInput) {
        searchInput.addEventListener("input", () => {
            currentSearchQuery = searchInput.value;
            if (searchClear) searchClear.style.display = currentSearchQuery ? "flex" : "none";
            renderItems(currentFilterCategory, 1);
        });
    }

    if (searchClear && searchInput) {
        searchClear.addEventListener("click", () => {
            searchInput.value = "";
            currentSearchQuery = "";
            searchClear.style.display = "none";
            renderItems(currentFilterCategory, 1);
        });
    }

    if (filterNav) {
        const buttons = filterNav.querySelectorAll(".filter-btn");
        buttons.forEach(btn => {
            btn.addEventListener("click", () => {
                buttons.forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                const cat = btn.getAttribute("data-filter");
                renderItems(cat, 1);
            });
        });
    }
}

/* ==========================================================================
   7B. Hero Dynamic Artwork Slideshow (Ken Burns + Crossfade)
   ========================================================================== */
function initHeroSlideshow() {
    const stage = document.getElementById("heroSlideshow");
    const track = document.getElementById("heroSlidesTrack");
    const dotsWrap = document.getElementById("heroSlideDots");
    const tagEl = document.getElementById("heroSlideTag");
    const titleEl = document.getElementById("heroSlideTitle");
    const prevBtn = document.getElementById("heroSlidePrev");
    const nextBtn = document.getElementById("heroSlideNext");

    if (!stage || !track) return;

    const slidesData = (CURRENT_ALL_PORTFOLIO && CURRENT_ALL_PORTFOLIO.length > 0)
        ? CURRENT_ALL_PORTFOLIO.slice(0, 10)
        : [{
            id: "hero-default",
            image: "assets/images/WhatsApp Image 2026-11-19 at 3.07.25 PM (1).jpeg",
            title: "MSK Royal Digital Art Portrait",
            tag: "Digital Art",
            badge: "Featured"
        }];

    track.innerHTML = slidesData.map((item, idx) => {
        const isVideo = Boolean(item.videoUrl || item.mediaType === "video");
        const thumbSrc = item.image || (isVideo && window.MSK_STORAGE ? (window.MSK_STORAGE.parseVideoUrl(item.videoUrl)?.thumbUrl || "assets/images/logo.jpg") : "assets/images/logo.jpg");
        const safeId = escapeHtml(item.id);
        const safeTitle = escapeHtml(item.title || "MSK Studio Artwork");
        const safeCloud = escapeHtml(item.cloudUrl || "");
        return `
        <div class="hero-slide ${idx === 0 ? "active" : ""}" data-id="${safeId}" onclick="openLightbox('${safeId}')">
            <img src="${escapeHtml(thumbSrc)}" ${safeCloud ? `onerror="if(this.src !== '${safeCloud}') this.src='${safeCloud}';"` : ""} alt="${safeTitle}">
        </div>
        `;
    }).join("");

    const slideEls = track.querySelectorAll(".hero-slide");
    let currentIndex = 0;
    let autoTimer = null;

    if (dotsWrap) {
        dotsWrap.innerHTML = slidesData.length > 1
            ? slidesData.map((_, idx) => `<button type="button" class="hero-slide-dot ${idx === 0 ? "active" : ""}" aria-label="Go to slide ${idx + 1}" data-idx="${idx}"></button>`).join("")
            : "";
    }

    const dotEls = dotsWrap ? dotsWrap.querySelectorAll(".hero-slide-dot") : [];

    function showSlide(nextIdx) {
        if (slideEls.length === 0) return;
        currentIndex = (nextIdx + slideEls.length) % slideEls.length;

        slideEls.forEach((el, i) => el.classList.toggle("active", i === currentIndex));
        dotEls.forEach((dot, i) => dot.classList.toggle("active", i === currentIndex));

        const activeItem = slidesData[currentIndex];
        if (tagEl) tagEl.textContent = activeItem.tag || activeItem.category || "MSK Art";
        if (titleEl) titleEl.textContent = activeItem.title || "MSK Studio Creation";
    }

    function startAutoPlay() {
        stopAutoPlay();
        if (slideEls.length > 1) {
            autoTimer = setInterval(() => showSlide(currentIndex + 1), 3600);
        }
    }

    function stopAutoPlay() {
        if (autoTimer) {
            clearInterval(autoTimer);
            autoTimer = null;
        }
    }

    showSlide(0);
    startAutoPlay();

    if (prevBtn) {
        prevBtn.style.display = slideEls.length > 1 ? "flex" : "none";
        prevBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            showSlide(currentIndex - 1);
            startAutoPlay();
        });
    }

    if (nextBtn) {
        nextBtn.style.display = slideEls.length > 1 ? "flex" : "none";
        nextBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            showSlide(currentIndex + 1);
            startAutoPlay();
        });
    }

    dotEls.forEach(dot => {
        dot.addEventListener("click", (e) => {
            e.stopPropagation();
            const idx = parseInt(dot.getAttribute("data-idx"), 10);
            showSlide(idx);
            startAutoPlay();
        });
    });

    stage.addEventListener("mouseenter", stopAutoPlay);
    stage.addEventListener("mouseleave", startAutoPlay);

    // Touch swipe support on mobile
    let touchStartX = 0;
    stage.addEventListener("touchstart", (e) => {
        touchStartX = e.touches[0].clientX;
        stopAutoPlay();
    }, { passive: true });
    stage.addEventListener("touchend", (e) => {
        const diff = touchStartX - e.changedTouches[0].clientX;
        if (Math.abs(diff) > 40) {
            showSlide(diff > 0 ? currentIndex + 1 : currentIndex - 1);
        }
        startAutoPlay();
    }, { passive: true });
}

/* ==========================================================================
   8. Live Price Estimator & Instant WhatsApp Booking
   ========================================================================== */
function initPriceEstimator() {
    const serviceSelect = document.getElementById("estimatorServiceSelect");
    const optionSelect = document.getElementById("estimatorOptionSelect");
    const finishSelect = document.getElementById("estimatorFinishSelect");
    const giftWrapCheck = document.getElementById("checkGiftWrap");
    const expressDeliveryCheck = document.getElementById("checkExpressDelivery");
    
    const priceDisplay = document.getElementById("summaryTotalPrice");
    const origPriceDisplay = document.getElementById("summaryOriginalPrice");
    const couponInput = document.getElementById("estimatorCouponInput");
    const couponBtn = document.getElementById("btnApplyEstimatorCoupon");
    const couponFeedback = document.getElementById("estimatorCouponFeedback");
    const itemSummaryService = document.getElementById("summaryServiceName");
    const itemSummaryOption = document.getElementById("summaryOptionName");
    const itemSummaryFinish = document.getElementById("summaryFinishName");
    const waOrderBtn = document.getElementById("btnOrderWhatsApp");

    if (!serviceSelect || !optionSelect || !finishSelect) return;

    let appliedCouponCode = "";

    // Populate service select options
    serviceSelect.innerHTML = Object.keys(ACTIVE_ESTIMATOR_PRESETS).map(key => `
        <option value="${escapeHtml(key)}">${escapeHtml(ACTIVE_ESTIMATOR_PRESETS[key].name)}</option>
    `).join("");

    function updateOptions() {
        const currentServiceKey = serviceSelect.value;
        const preset = ACTIVE_ESTIMATOR_PRESETS[currentServiceKey];

        // Options
        optionSelect.innerHTML = preset.options.map((opt, idx) => `
            <option value="${idx}" data-price="${opt.addPrice}">${escapeHtml(opt.label)}</option>
        `).join("");

        // Finishes
        finishSelect.innerHTML = preset.finishes.map((f, idx) => `
            <option value="${idx}" data-price="${f.addPrice}">${escapeHtml(f.label)}</option>
        `).join("");

        calculateTotal();
    }

    function calculateTotal() {
        const currentServiceKey = serviceSelect.value;
        const preset = ACTIVE_ESTIMATOR_PRESETS[currentServiceKey];

        const optSelected = optionSelect.options[optionSelect.selectedIndex];
        const finishSelected = finishSelect.options[finishSelect.selectedIndex];

        const base = Number(preset.basePrice) || 0;
        const optAdd = optSelected ? parseInt(optSelected.getAttribute("data-price") || 0) : 0;
        const finishAdd = finishSelected ? parseInt(finishSelected.getAttribute("data-price") || 0) : 0;

        let addOns = 0;
        let addOnsList = [];

        if (giftWrapCheck && giftWrapCheck.checked) {
            addOns += 99;
            addOnsList.push("Gift Wrapping (+₹99)");
        }
        if (expressDeliveryCheck && expressDeliveryCheck.checked) {
            addOns += 199;
            addOnsList.push("Priority Rush Processing (+₹199)");
        }

        const subtotal = base + optAdd + finishAdd + addOns;
        let finalTotal = subtotal;
        let couponNote = "";

        if (appliedCouponCode) {
            const evalRes = evaluateCoupon(appliedCouponCode, subtotal);
            if (evalRes.valid) {
                finalTotal = evalRes.finalTotal;
                couponNote = `\n🏷️ Coupon Applied: ${evalRes.code} (-₹${evalRes.discount.toLocaleString("en-IN")})`;
                if (origPriceDisplay) {
                    origPriceDisplay.textContent = `₹${subtotal.toLocaleString("en-IN")}`;
                    origPriceDisplay.style.display = "inline";
                }
                if (couponFeedback) {
                    couponFeedback.textContent = evalRes.message;
                    couponFeedback.style.color = "#16a34a";
                    couponFeedback.style.display = "block";
                }
            } else {
                appliedCouponCode = "";
                if (origPriceDisplay) origPriceDisplay.style.display = "none";
                if (couponFeedback) {
                    couponFeedback.textContent = evalRes.message;
                    couponFeedback.style.color = "#dc2626";
                    couponFeedback.style.display = "block";
                }
            }
        } else {
            if (origPriceDisplay) origPriceDisplay.style.display = "none";
        }

        // Animate counter
        if (priceDisplay) {
            priceDisplay.textContent = finalTotal.toLocaleString("en-IN");
        }

        // Update summary text
        if (itemSummaryService) itemSummaryService.textContent = preset.name;
        if (itemSummaryOption) itemSummaryOption.textContent = optSelected ? optSelected.text.split(" (+")[0] : "-";
        if (itemSummaryFinish) itemSummaryFinish.textContent = finishSelected ? finishSelected.text.split(" (+")[0] : "-";

        // Build WhatsApp message
        if (waOrderBtn) {
            const message = 
`Vanakkam MSK Studio! I want to place an order via your website:
━━━━━━━━━━━━━━━━━
🎨 Service: ${preset.name}
📐 Specification: ${optSelected ? optSelected.text : ''}
✨ Finish/Speed: ${finishSelected ? finishSelected.text : ''}
🎁 Extras: ${addOnsList.length > 0 ? addOnsList.join(", ") : "Standard"}${couponNote}
💰 Estimated Total: ₹${finalTotal.toLocaleString("en-IN")}
━━━━━━━━━━━━━━━━━
Please guide me on sending photos/files and payment details!`;

            const waLink = `https://wa.me/${ACTIVE_STUDIO_CONFIG.whatsappNumber || STUDIO_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
            waOrderBtn.href = waLink;
        }
    }

    if (couponBtn && couponInput) {
        couponBtn.addEventListener("click", () => {
            appliedCouponCode = couponInput.value.trim().toUpperCase();
            if (!appliedCouponCode && couponFeedback) {
                couponFeedback.style.display = "none";
            }
            calculateTotal();
        });
    }

    serviceSelect.addEventListener("change", updateOptions);
    optionSelect.addEventListener("change", calculateTotal);
    finishSelect.addEventListener("change", calculateTotal);
    if (giftWrapCheck) giftWrapCheck.addEventListener("change", calculateTotal);
    if (expressDeliveryCheck) expressDeliveryCheck.addEventListener("change", calculateTotal);

    updateOptions();
}

// Global helper to switch calculator service from service cards
window.selectServiceForCalculator = function(serviceId) {
    const serviceSelect = document.getElementById("estimatorServiceSelect");
    const estimatorSection = document.getElementById("calculator");
    if (serviceSelect && estimatorSection) {
        serviceSelect.value = serviceId;
        serviceSelect.dispatchEvent(new Event("change"));
        estimatorSection.scrollIntoView({ behavior: "smooth" });
    }
};

/* ==========================================================================
   9. Testimonials Carousel / Grid (Merged Cloud + Local + Default)
   ========================================================================== */
async function initTestimonials(cloudSnap = null) {
    const container = document.getElementById("testimonialsGrid");
    if (!container) return;

    let customReviews = [];
    if (window.MSK_STORAGE) {
        try {
            const latestRev = await window.MSK_STORAGE.pickLatestSetting("customTestimonials", cloudSnap, "testimonials", []);
            if (Array.isArray(latestRev)) customReviews = latestRev;
        } catch {}
    }

    const defaults = typeof TESTIMONIALS_DATA !== "undefined" ? TESTIMONIALS_DATA : [];
    const merged = [...customReviews, ...defaults];

    container.innerHTML = merged.map(t => {
        const stars = "★".repeat(Math.min(5, Math.max(1, Number(t.rating) || 5)));
        const avatarSrc = escapeHtml(t.avatar || "assets/images/logo.jpg");
        const safeCloud = escapeHtml(t.cloudUrl || "");
        const safeName = escapeHtml(t.name);
        return `
        <div class="testimonial-card">
            <div class="rating-stars">${stars}</div>
            <p class="testimonial-quote">"${escapeHtml(t.text)}"</p>
            <div class="testimonial-author">
                <img src="${avatarSrc}" ${safeCloud ? `onerror="if(this.src !== '${safeCloud}') this.src='${safeCloud}';"` : ''} alt="${safeName}" class="author-avatar" loading="lazy">
                <div class="author-info">
                    <h4>${safeName}</h4>
                    <p>${escapeHtml(t.role || 'Verified Customer')}</p>
                </div>
            </div>
        </div>
        `;
    }).join("");
}

/* ==========================================================================
   10. FAQ Accordion Toggle
   ========================================================================== */
function initFaqAccordion() {
    const container = document.getElementById("faqContainer");
    if (!container || !FAQS_DATA) return;

    container.innerHTML = FAQS_DATA.map((faq, idx) => `
        <div class="faq-item ${idx === 0 ? 'active' : ''}">
            <button class="faq-question">
                <span>${faq.q}</span>
                <span class="faq-icon-arrow">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                </span>
            </button>
            <div class="faq-answer" style="${idx === 0 ? 'max-height: 250px;' : ''}">
                <p>${faq.a}</p>
            </div>
        </div>
    `).join("");

    const items = container.querySelectorAll(".faq-item");
    items.forEach(item => {
        const btn = item.querySelector(".faq-question");
        const answer = item.querySelector(".faq-answer");

        btn.addEventListener("click", () => {
            const isActive = item.classList.contains("active");

            // Close all
            items.forEach(other => {
                other.classList.remove("active");
                const otherAns = other.querySelector(".faq-answer");
                if (otherAns) otherAns.style.maxHeight = null;
            });

            if (!isActive) {
                item.classList.add("active");
                answer.style.maxHeight = answer.scrollHeight + 30 + "px";
            }
        });
    });
}

/* ==========================================================================
   11. Fullscreen Lightbox Modal
   ========================================================================== */
function initLightbox() {
    const modal = document.getElementById("lightboxModal");
    const closeBtn = document.getElementById("lightboxCloseBtn");
    if (!modal) return;

    if (closeBtn) {
        closeBtn.addEventListener("click", closeLightbox);
    }

    modal.addEventListener("click", (e) => {
        if (e.target === modal) {
            closeLightbox();
        }
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeLightbox();
        }
    });
}

window.openLightbox = function(itemId) {
    const modal = document.getElementById("lightboxModal");
    const mediaSlot = document.getElementById("lightboxMediaSlot");
    const titleEl = document.getElementById("lightboxTitle");
    const tagEl = document.getElementById("lightboxTag");
    const orderBtn = document.getElementById("lightboxOrderBtn");
    const extVideoBtn = document.getElementById("lightboxExternalVideoBtn");
    
    const item = CURRENT_ALL_PORTFOLIO.find(p => String(p.id) === String(itemId)) || 
                 (typeof PORTFOLIO_ITEMS !== "undefined" ? PORTFOLIO_ITEMS.find(p => String(p.id) === String(itemId)) : null) ||
                 (String(itemId) === "hero-default" ? {
                     id: "hero-default",
                     image: "assets/images/WhatsApp Image 2026-11-19 at 3.07.25 PM (1).jpeg",
                     title: "MSK Royal Digital Art Portrait",
                     tag: "Digital Art",
                     badge: "Featured",
                     category: "digital-art"
                 } : null);

    if (modal && item) {
        if (mediaSlot) {
            const parsedVideo = item.videoUrl && window.MSK_STORAGE ? window.MSK_STORAGE.parseVideoUrl(item.videoUrl) : null;
            if (parsedVideo && parsedVideo.provider === "youtube") {
                mediaSlot.innerHTML = `<div class="lightbox-video-frame ${parsedVideo.isVertical ? 'vertical' : ''}"><iframe src="${escapeHtml(parsedVideo.embedUrl)}" title="${escapeHtml(item.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
            } else if (parsedVideo && parsedVideo.provider === "mp4") {
                mediaSlot.innerHTML = `<video class="lightbox-video-player" src="${escapeHtml(parsedVideo.embedUrl)}" controls autoplay playsinline></video>`;
            } else {
                const imgSrc = escapeHtml(item.image || (parsedVideo && parsedVideo.thumbUrl) || "assets/images/logo.jpg");
                const safeCloud = escapeHtml(item.cloudUrl || "");
                mediaSlot.innerHTML = `<img src="${imgSrc}" ${safeCloud ? `onerror="if(this.src !== '${safeCloud}') this.src='${safeCloud}';"` : ''} alt="${escapeHtml(item.title)}" class="lightbox-image" id="lightboxImg">`;
            }

            if (extVideoBtn) {
                if (parsedVideo && parsedVideo.originalUrl) {
                    extVideoBtn.href = parsedVideo.originalUrl;
                    extVideoBtn.style.display = "inline-flex";
                    extVideoBtn.textContent = parsedVideo.provider === "instagram" ? "Watch Reel on Instagram ↗" : "Open Video Link ↗";
                } else {
                    extVideoBtn.style.display = "none";
                }
            }
        }

        titleEl.textContent = item.title;
        tagEl.textContent = `${item.tag || 'Artwork'} • ${item.badge || 'MSK Studio'}`;
        if (orderBtn) {
            const waNum = ACTIVE_STUDIO_CONFIG.whatsappNumber || STUDIO_CONFIG.whatsappNumber;
            const msg = `Vanakkam MSK Studio! I liked "${item.title}" (${item.tag || item.category}) on your website and want to order a similar design.`;
            orderBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
            orderBtn.target = "_blank";
            orderBtn.rel = "noopener noreferrer";
        }
        modal.classList.add("active");
        document.body.style.overflow = "hidden";
    }
};

window.closeLightbox = function() {
    const modal = document.getElementById("lightboxModal");
    const mediaSlot = document.getElementById("lightboxMediaSlot");
    if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
        // Clear video/iframe playback immediately on close
        if (mediaSlot) {
            mediaSlot.innerHTML = `<img src="" alt="Artwork Preview" class="lightbox-image" id="lightboxImg">`;
        }
    }
};

/* ==========================================================================
   12. Quick Inquiry Form
   ========================================================================== */
function initInquiryForm() {
    const form = document.getElementById("inquiryForm");
    if (!form) return;

    form.addEventListener("submit", (e) => {
        e.preventDefault();

        const name = document.getElementById("inputName").value.trim();
        const phone = document.getElementById("inputPhone").value.trim();
        const service = document.getElementById("inputService").value;
        const details = document.getElementById("inputDetails").value.trim();

        if (!name || !phone) {
            showToast("Please fill in your name and phone number!");
            return;
        }

        const msg = 
`Vanakkam MSK Studio! Direct Inquiry from Website:
━━━━━━━━━━━━━━━━━
👤 Name: ${name}
📞 Contact: ${phone}
🎨 Interested Service: ${service}
📝 Project Details: ${details || 'General inquiry'}
━━━━━━━━━━━━━━━━━
Looking forward to your reply!`;

        const waUrl = `https://wa.me/${ACTIVE_STUDIO_CONFIG.whatsappNumber || STUDIO_CONFIG.whatsappNumber}?text=${encodeURIComponent(msg)}`;
        window.open(waUrl, "_blank");

        showToast("Opening WhatsApp with your inquiry! 🚀");
        form.reset();
    });
}

function showToast(msg) {
    let toast = document.getElementById("toastNotice");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toastNotice";
        toast.className = "toast-notice";
        document.body.appendChild(toast);
    }

    toast.innerHTML = `<span>✨ ${msg}</span>`;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 4000);
}

/* ==========================================================================
   13. 3D Card Tilt Effect for Desktop
   ========================================================================== */
function initTiltEffect() {
    if (window.innerWidth < 992) return; // Only on desktop

    const tiltCards = document.querySelectorAll(".hero-visual-card, .service-card");

    tiltCards.forEach(card => {
        card.addEventListener("mousemove", (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const centerX = rect.width / 2;
            const centerY = rect.height / 2;

            const rotateX = ((y - centerY) / centerY) * -6;
            const rotateY = ((x - centerX) / centerX) * 6;

            card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
        });

        card.addEventListener("mouseleave", () => {
            card.style.transform = "perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0)";
        });
    });
}

/* ==========================================================================
   14. Admin-Controlled Festival Offer & Countdown Banner
   ========================================================================== */
async function initPromoOfferBanner(cloudSnap = null) {
    const banner = document.getElementById("promoOfferBanner");
    if (!banner) return;

    let offer = null;
    if (window.MSK_STORAGE) {
        try {
            offer = await window.MSK_STORAGE.pickLatestSetting("offerBanner", cloudSnap, "offerBanner", null);
        } catch {}
    }

    if (!offer || !offer.enabled) {
        banner.style.display = "none";
        return;
    }

    const badgeEl = document.getElementById("promoOfferBadge");
    const textEl = document.getElementById("promoOfferHeadline");
    const ctaEl = document.getElementById("promoOfferCta");
    const countdownEl = document.getElementById("promoOfferCountdown");
    const closeBtn = document.getElementById("promoOfferClose");
    const thumbEl = document.getElementById("promoOfferThumb");
    const viewPosterBtn = document.getElementById("promoOfferPosterBtn");

    // Modal elements
    const modal = document.getElementById("offerPosterModal");
    const modalClose = document.getElementById("offerPosterCloseBtn");
    const modalMedia = document.getElementById("offerPosterModalMedia");
    const modalImg = document.getElementById("offerPosterModalImg");
    const modalBadge = document.getElementById("offerModalBadge");
    const modalTitle = document.getElementById("offerModalHeadline");
    const modalCountdown = document.getElementById("offerModalCountdown");
    const modalWaBtn = document.getElementById("offerPosterWaBtn");

    if (badgeEl) badgeEl.textContent = offer.badgeText || "LIMITED OFFER";
    if (textEl) textEl.textContent = offer.headline || "Special Offer on Custom Frames & Design!";
    if (ctaEl) ctaEl.textContent = offer.ctaText || "Claim Offer →";

    if (modalBadge) modalBadge.textContent = offer.badgeText || "LIMITED OFFER";
    if (modalTitle) modalTitle.textContent = offer.headline || "Special Studio Offer";
    if (modalWaBtn) {
        const waNum = ACTIVE_STUDIO_CONFIG.whatsappNumber || STUDIO_CONFIG.whatsappNumber;
        const msg = `Vanakkam MSK Studio! I saw your special offer (${offer.badgeText || "Offer"}: ${offer.headline || ""}) and would like to claim it!`;
        modalWaBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
    }

    const openOfferModal = () => {
        if (!modal) return;
        modal.classList.add("active");
        document.body.style.overflow = "hidden";
    };
    const closeOfferModal = () => {
        if (!modal) return;
        modal.classList.remove("active");
        document.body.style.overflow = "";
    };

    if (modalClose) modalClose.addEventListener("click", closeOfferModal);
    if (modal) {
        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeOfferModal();
        });
    }

    const hasOfferImg = Boolean(offer.image);
    if (hasOfferImg) {
        const applyImg = (el) => {
            if (!el) return;
            if (offer.cloudUrl) {
                el.onerror = () => { if (el.src !== offer.cloudUrl) el.src = offer.cloudUrl; };
            }
            el.src = offer.image;
        };
        applyImg(thumbEl);
        applyImg(modalImg);

        if (thumbEl) {
            thumbEl.style.display = "block";
            thumbEl.addEventListener("click", openOfferModal);
        }
        if (viewPosterBtn) {
            viewPosterBtn.style.display = "inline-flex";
            viewPosterBtn.addEventListener("click", openOfferModal);
        }
        if (modalMedia) modalMedia.style.display = "flex";
    }

    if (sessionStorage.getItem("msk_offer_dismissed") !== "1") {
        banner.style.display = "block";
    }

    // Auto-show welcome Offer Poster popup once per session if enabled & image exists
    if (hasOfferImg && offer.showPopup && sessionStorage.getItem("msk_offer_popup_shown") !== "1") {
        setTimeout(() => {
            openOfferModal();
            sessionStorage.setItem("msk_offer_popup_shown", "1");
        }, 700);
    }

    if (closeBtn) {
        closeBtn.addEventListener("click", () => {
            banner.style.display = "none";
            sessionStorage.setItem("msk_offer_dismissed", "1");
        });
    }

    if (countdownEl && offer.endDate) {
        const targetMs = new Date(offer.endDate).getTime();
        if (!Number.isNaN(targetMs) && targetMs > Date.now()) {
            countdownEl.style.display = "inline-flex";
            if (modalCountdown) modalCountdown.style.display = "block";
            let countdownTimer = null;
            const tick = () => {
                const diff = targetMs - Date.now();
                if (diff <= 0) {
                    countdownEl.style.display = "none";
                    if (modalCountdown) modalCountdown.style.display = "none";
                    if (countdownTimer) clearInterval(countdownTimer);
                    return;
                }
                const d = Math.floor(diff / 86400000);
                const h = Math.floor((diff % 86400000) / 3600000);
                const m = Math.floor((diff % 3600000) / 60000);
                const s = Math.floor((diff % 60000) / 1000);
                const pad = (n) => String(n).padStart(2, "0");
                const formatted = d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s` : `${pad(h)}:${pad(m)}:${pad(s)}`;
                countdownEl.textContent = formatted;
                if (modalCountdown) modalCountdown.textContent = `⏳ Offer Ends In: ${formatted}`;
            };
            tick();
            countdownTimer = setInterval(tick, 1000);
        }
    }
}

/* ==========================================================================
   15. Dynamic Before & After Slider Loader (Admin & Cloud Sync)
   ========================================================================== */
async function applyDynamicBeforeAfter(cloudSnap = null) {
    let ba = null;
    if (window.MSK_STORAGE) {
        try {
            ba = await window.MSK_STORAGE.pickLatestSetting("beforeAfter", cloudSnap, "beforeAfter", null);
        } catch {}
    }
    if (!ba) return;

    const beforeImg = document.getElementById("comparisonBeforeImg");
    const afterImg = document.getElementById("comparisonAfterImg");
    const beforeBadge = document.getElementById("comparisonBeforeBadge");
    const afterBadge = document.getElementById("comparisonAfterBadge");

    if (beforeImg && ba.beforeImage) {
        if (ba.beforeCloudUrl) {
            beforeImg.onerror = () => { if (beforeImg.src !== ba.beforeCloudUrl) beforeImg.src = ba.beforeCloudUrl; };
        }
        beforeImg.src = ba.beforeImage;
    }
    if (afterImg && ba.afterImage) {
        if (ba.afterCloudUrl) {
            afterImg.onerror = () => { if (afterImg.src !== ba.afterCloudUrl) afterImg.src = ba.afterCloudUrl; };
        }
        afterImg.src = ba.afterImage;
    }
    if (beforeBadge && ba.beforeLabel) beforeBadge.textContent = ba.beforeLabel;
    if (afterBadge && ba.afterLabel) afterBadge.textContent = ba.afterLabel;
}

/* ==========================================================================
   16. Interactive "Try Your Photo in a Frame" Live Mockup Studio
   ========================================================================== */
function initFrameMockupStudio() {
    const fileInput = document.getElementById("framePhotoInput");
    const previewImg = document.getElementById("framePreviewImg");
    const wrapper = document.getElementById("frameMockupWrapper");
    const fileLabel = document.getElementById("frameUploadFileName");
    const styleBtns = document.querySelectorAll(".frame-style-btn");
    const spotifyGroup = document.getElementById("spotifyControlsGroup");
    const spotifyPlate = document.getElementById("spotifyFramePlate");
    const songInput = document.getElementById("spotifySongInput");
    const artistInput = document.getElementById("spotifyArtistInput");
    const songPreview = document.getElementById("spotifySongPreview");
    const artistPreview = document.getElementById("spotifyArtistPreview");
    const sizeSelect = document.getElementById("frameSizeSelect");
    const fitSelect = document.getElementById("frameFitSelect");
    const priceEl = document.getElementById("frameMockupPrice");
    const origFramePriceEl = document.getElementById("frameMockupOriginalPrice");
    const frameCouponInput = document.getElementById("frameCouponInput");
    const frameCouponBtn = document.getElementById("btnApplyFrameCoupon");
    const frameCouponFeedback = document.getElementById("frameCouponFeedback");
    const downloadBtn = document.getElementById("btnDownloadMockup");
    const shareBtn = document.getElementById("btnShareMockup");
    const orderBtn = document.getElementById("btnOrderFrameMockup");

    if (!wrapper || !previewImg) return;

    let selectedStyle = "led-glow";
    let selectedStyleLabel = "LED Backlit Glow";
    let baseStylePrice = 699;
    let appliedFrameCoupon = "";

    function updateMockupUI() {
        wrapper.className = `frame-mockup-wrapper style-${selectedStyle}`;
        const isSpotify = selectedStyle === "spotify-frame";
        if (spotifyGroup) spotifyGroup.style.display = isSpotify ? "block" : "none";
        if (spotifyPlate) spotifyPlate.style.display = isSpotify ? "block" : "none";

        if (fitSelect) {
            previewImg.style.objectFit = fitSelect.value === "contain" ? "contain" : "cover";
        }

        const sizeOpt = sizeSelect ? sizeSelect.options[sizeSelect.selectedIndex] : null;
        const addPrice = sizeOpt ? parseInt(sizeOpt.getAttribute("data-add") || "0", 10) : 0;
        const subtotal = baseStylePrice + addPrice;
        let finalTotal = subtotal;
        let couponLine = "";

        if (appliedFrameCoupon) {
            const evalRes = evaluateCoupon(appliedFrameCoupon, subtotal);
            if (evalRes.valid) {
                finalTotal = evalRes.finalTotal;
                couponLine = `\n🏷️ Coupon: ${evalRes.code} (-₹${evalRes.discount.toLocaleString("en-IN")})`;
                if (origFramePriceEl) {
                    origFramePriceEl.textContent = `₹${subtotal.toLocaleString("en-IN")} `;
                    origFramePriceEl.style.display = "inline";
                }
                if (frameCouponFeedback) {
                    frameCouponFeedback.textContent = evalRes.message;
                    frameCouponFeedback.style.color = "#16a34a";
                    frameCouponFeedback.style.display = "block";
                }
            } else {
                appliedFrameCoupon = "";
                if (origFramePriceEl) origFramePriceEl.style.display = "none";
                if (frameCouponFeedback) {
                    frameCouponFeedback.textContent = evalRes.message;
                    frameCouponFeedback.style.color = "#dc2626";
                    frameCouponFeedback.style.display = "block";
                }
            }
        } else {
            if (origFramePriceEl) origFramePriceEl.style.display = "none";
        }

        if (priceEl) priceEl.textContent = finalTotal.toLocaleString("en-IN");

        if (orderBtn) {
            const waNum = ACTIVE_STUDIO_CONFIG.whatsappNumber || STUDIO_CONFIG.whatsappNumber;
            const sizeText = sizeOpt ? sizeOpt.value : "8x12 inches";
            const songLine = isSpotify && songInput ? `\n🎵 Spotify Track: ${songInput.value} - ${artistInput ? artistInput.value : ""}` : "";
            const msg = `Vanakkam MSK Studio! I created a frame mockup on your website and want to order:\n━━━━━━━━━━━━━━━━━\n🖼️ Frame Style: ${selectedStyleLabel}\n📐 Frame Size: ${sizeText}${songLine}${couponLine}\n💰 Estimated Price: ₹${finalTotal.toLocaleString("en-IN")}\n━━━━━━━━━━━━━━━━━\nI will send my photo right now!`;
            orderBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
        }
    }

    if (frameCouponBtn && frameCouponInput) {
        frameCouponBtn.addEventListener("click", () => {
            appliedFrameCoupon = frameCouponInput.value.trim().toUpperCase();
            if (!appliedFrameCoupon && frameCouponFeedback) frameCouponFeedback.style.display = "none";
            updateMockupUI();
        });
    }

    if (fileInput) {
        fileInput.addEventListener("change", (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file || !file.type.startsWith("image/")) return;
            if (fileLabel) fileLabel.textContent = `Selected: ${file.name}`;
            const reader = new FileReader();
            reader.onload = (ev) => {
                previewImg.src = ev.target.result;
                showToast("Photo loaded into your frame preview! 🖼️");
            };
            reader.readAsDataURL(file);
        });
    }

    styleBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            styleBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            selectedStyle = btn.getAttribute("data-style");
            selectedStyleLabel = btn.getAttribute("data-label");
            baseStylePrice = parseInt(btn.getAttribute("data-price") || "499", 10);
            updateMockupUI();
        });
    });

    if (songInput && songPreview) {
        songInput.addEventListener("input", () => {
            songPreview.textContent = songInput.value || "Your Favorite Song";
            updateMockupUI();
        });
    }
    if (artistInput && artistPreview) {
        artistInput.addEventListener("input", () => {
            artistPreview.textContent = artistInput.value || "Dedicated Memory";
            updateMockupUI();
        });
    }
    if (sizeSelect) sizeSelect.addEventListener("change", updateMockupUI);
    if (fitSelect) fitSelect.addEventListener("change", updateMockupUI);

    function renderFrameMockupCanvas() {
        const canvas = document.createElement("canvas");
        const isSpotify = selectedStyle === "spotify-frame";
        canvas.width = 900;
        canvas.height = isSpotify ? 1240 : 1080;
        const ctx = canvas.getContext("2d");

        ctx.fillStyle = "#FDF5E6";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const fx = 90, fy = 80, fw = 720, fh = isSpotify ? 1060 : 900;
        if (selectedStyle === "led-glow") {
            ctx.shadowColor = "rgba(248, 183, 57, 0.85)";
            ctx.shadowBlur = 45;
        } else {
            ctx.shadowColor = "rgba(59, 0, 11, 0.35)";
            ctx.shadowBlur = 32;
            ctx.shadowOffsetY = 18;
        }

        const borderColors = {
            "led-glow": "#4E000D",
            "matte-black": "#1c1c1e",
            "xanthous-gold": "#D49317",
            "acrylic-glass": "#FFFFFF",
            "spotify-frame": "#121212"
        };
        ctx.fillStyle = borderColors[selectedStyle] || "#1c1c1e";
        ctx.fillRect(fx, fy, fw, fh);
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        const pad = selectedStyle === "acrylic-glass" ? 14 : 36;
        const matPad = selectedStyle === "matte-black" || selectedStyle === "xanthous-gold" ? 28 : 0;
        if (matPad > 0) {
            ctx.fillStyle = "#FFFDF9";
            ctx.fillRect(fx + pad, fy + pad, fw - pad * 2, fh - pad * 2);
        }

        const ix = fx + pad + matPad;
        const iy = fy + pad + matPad;
        const iw = fw - (pad + matPad) * 2;
        const ih = (isSpotify ? fh - 210 : fh) - (pad + matPad) * 2;

        ctx.fillStyle = "#140003";
        ctx.fillRect(ix, iy, iw, ih);

        const img = previewImg;
        if (img && img.naturalWidth > 0) {
            const imgRatio = img.naturalWidth / img.naturalHeight;
            const boxRatio = iw / ih;
            let dw, dh, dx, dy;
            const useContain = fitSelect && fitSelect.value === "contain";
            if (useContain ? imgRatio > boxRatio : imgRatio < boxRatio) {
                dw = iw;
                dh = iw / imgRatio;
            } else {
                dh = ih;
                dw = ih * imgRatio;
            }
            dx = ix + (iw - dw) / 2;
            dy = iy + (ih - dh) / 2;
            ctx.save();
            ctx.beginPath();
            ctx.rect(ix, iy, iw, ih);
            ctx.clip();
            ctx.drawImage(img, dx, dy, dw, dh);
            ctx.restore();
        }

        if (isSpotify) {
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "bold 28px sans-serif";
            ctx.fillText(songInput ? songInput.value : "Memory Song", ix, iy + ih + 65);
            ctx.fillStyle = "#F8B739";
            ctx.font = "600 20px sans-serif";
            ctx.fillText(artistInput ? artistInput.value : "MSK STUDIO", ix, iy + ih + 102);
        }

        ctx.fillStyle = "rgba(119, 0, 20, 0.55)";
        ctx.font = "bold 18px sans-serif";
        ctx.fillText("MSK STUDIO • Frame Preview", 320, canvas.height - 28);
        return canvas;
    }

    if (downloadBtn) {
        downloadBtn.addEventListener("click", () => {
            try {
                const canvas = renderFrameMockupCanvas();
                const link = document.createElement("a");
                link.download = `msk-studio-frame-${selectedStyle}.png`;
                link.href = canvas.toDataURL("image/png");
                link.click();
                showToast("Frame mockup downloaded! Send it on WhatsApp 💬");
            } catch {
                showToast("Preview ready! Take a screenshot or click Order on WhatsApp.");
            }
        });
    }

    if (shareBtn) {
        shareBtn.addEventListener("click", async () => {
            try {
                const canvas = renderFrameMockupCanvas();
                const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
                if (blob && navigator.canShare) {
                    const file = new File([blob], `msk-studio-${selectedStyle}.png`, { type: "image/png" });
                    if (navigator.canShare({ files: [file] })) {
                        const sizeOpt = sizeSelect ? sizeSelect.options[sizeSelect.selectedIndex] : null;
                        await navigator.share({
                            title: "MSK STUDIO Frame Preview",
                            text: `MSK Studio Frame Mockup (${selectedStyleLabel} • ${sizeOpt ? sizeOpt.value : "A4"})`,
                            files: [file]
                        });
                        showToast("Shared frame preview! 🚀");
                        return;
                    }
                }
                const link = document.createElement("a");
                link.download = `msk-studio-frame-${selectedStyle}.png`;
                link.href = canvas.toDataURL("image/png");
                link.click();
                showToast("Preview saved! Attach it directly in WhatsApp 💬");
            } catch (err) {
                if (err && err.name !== "AbortError") {
                    showToast("Preview ready! Click Save or Order on WhatsApp.");
                }
            }
        });
    }

    updateMockupUI();
}

/* ==========================================================================
   17. PWA Install Prompt, Service Worker, Scroll-to-Top & Active Nav Spy
   ========================================================================== */
function initPwaAndUxPolish() {
    // 1. Register Service Worker cleanly
    if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    // 2. Capture PWA Install Prompt
    let deferredPrompt = null;
    const installBtn = document.getElementById("pwaInstallBtn");
    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (installBtn) installBtn.style.display = "inline-flex";
    });

    if (installBtn) {
        installBtn.addEventListener("click", async () => {
            if (!deferredPrompt) return;
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            deferredPrompt = null;
            installBtn.style.display = "none";
        });
    }

    // 3. Scroll To Top Button & Active Nav Highlighting
    const scrollBtn = document.getElementById("scrollTopBtn");
    const sections = document.querySelectorAll("section[id]");
    const navLinks = document.querySelectorAll(".nav-link");

    window.addEventListener("scroll", () => {
        if (scrollBtn) {
            scrollBtn.classList.toggle("visible", window.scrollY > 520);
        }

        let currentId = "";
        sections.forEach(sec => {
            const top = sec.offsetTop - 130;
            if (window.scrollY >= top) currentId = sec.getAttribute("id");
        });
        navLinks.forEach(link => {
            link.classList.toggle("active", link.getAttribute("href") === `#${currentId}`);
        });
    }, { passive: true });

    if (scrollBtn) {
        scrollBtn.addEventListener("click", () => {
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    }
}

/* ==========================================================================
   18. Admin-Controlled Seasonal Festival Theme (Winter / Pongal / Diwali / Valentine)
   ========================================================================== */
async function initWinterFestiveEffects(cloudSnap = null) {
    const lightsStrip = document.getElementById("festiveLightsStrip");
    const canvas = document.getElementById("snowCanvas");
    const toggleBtn = document.getElementById("snowToggleBtn");
    const heroSeasonEl = document.getElementById("heroSeasonBadgeText");
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let themeCfg = { theme: "winter", showToggle: true };
    if (window.MSK_STORAGE) {
        try {
            const loaded = await window.MSK_STORAGE.pickLatestSetting("seasonalTheme", cloudSnap, "seasonalTheme", themeCfg);
            if (loaded && loaded.theme) themeCfg = loaded;
        } catch {}
    }

    const activeTheme = String(themeCfg.theme || "winter").toLowerCase();
    const THEME_META = {
        winter: {
            icon: "❄️",
            badge: "❄️ Festive Season • Orders Open • All-India Safe Delivery",
            bulbs: ["gold", "burgundy", "emerald", "pearl"]
        },
        pongal: {
            icon: "🌾",
            badge: "🌾 Pongal Special • Orders Open • All-India Safe Delivery",
            bulbs: ["gold", "amber", "emerald", "pearl"]
        },
        diwali: {
            icon: "🪔",
            badge: "🪔 Festive Glow • Orders Open • All-India Safe Delivery",
            bulbs: ["amber", "gold", "burgundy", "pearl"]
        },
        valentine: {
            icon: "❤️",
            badge: "❤️ Gift Season • Orders Open • All-India Safe Delivery",
            bulbs: ["rose", "burgundy", "gold", "pearl"]
        },
        none: {
            icon: "✨",
            badge: "Orders Open • All-India Safe Delivery",
            bulbs: []
        }
    };

    const meta = THEME_META[activeTheme] || THEME_META.winter;
    if (heroSeasonEl) heroSeasonEl.textContent = meta.badge;

    if (activeTheme === "none") {
        if (lightsStrip) lightsStrip.style.display = "none";
        if (toggleBtn) toggleBtn.style.display = "none";
        return;
    }

    if (lightsStrip) {
        const bulbCount = window.innerWidth < 768 ? 16 : 30;
        lightsStrip.innerHTML = Array.from({ length: bulbCount }, (_, i) => {
            const cls = meta.bulbs[i % meta.bulbs.length];
            return `<span class="festive-bulb ${cls}"></span>`;
        }).join("");
    }

    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let fxEnabled = !reducedMotion;
    try {
        const saved = localStorage.getItem("msk_snow_enabled");
        if (saved === "0") fxEnabled = false;
        if (saved === "1" && !reducedMotion) fxEnabled = true;
    } catch {}

    if (toggleBtn) {
        toggleBtn.textContent = meta.icon;
        toggleBtn.style.display = themeCfg.showToggle === false ? "none" : "flex";
    }

    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;
    let rafId = null;

    window.addEventListener("resize", () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    });

    const flakeCount = width > 768 ? 42 : 22;
    const flakes = Array.from({ length: flakeCount }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 2.6 + 1.5,
        speedY: activeTheme === "diwali" ? -(Math.random() * 0.75 + 0.35) : (Math.random() * 0.85 + 0.45),
        swayAmp: Math.random() * 0.45 + 0.15,
        swayPhase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.02,
        alpha: Math.random() * 0.45 + 0.42,
        variant: idx % 6
    }));

    function drawParticle(f) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.globalAlpha = f.alpha;

        if (activeTheme === "valentine" && f.variant !== 0) {
            const s = f.r * 1.4;
            ctx.fillStyle = f.variant % 2 === 0 ? "#D91E43" : "#FB7185";
            ctx.beginPath();
            ctx.moveTo(0, s * 0.4);
            ctx.bezierCurveTo(-s, -s * 0.5, -s * 1.2, s * 0.5, 0, s * 1.25);
            ctx.bezierCurveTo(s * 1.2, s * 0.5, s, -s * 0.5, 0, s * 0.4);
            ctx.fill();
        } else if (activeTheme === "diwali" || activeTheme === "pongal" || f.variant === 0) {
            const s = f.r * 1.55;
            ctx.fillStyle = (activeTheme === "pongal" && f.variant % 3 === 1) ? "#10B981" : (activeTheme === "diwali" && f.variant % 2 === 1 ? "#F59E0B" : "#F8B739");
            ctx.shadowColor = "rgba(248, 183, 57, 0.75)";
            ctx.shadowBlur = 7;
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.quadraticCurveTo(0, 0, s, 0);
            ctx.quadraticCurveTo(0, 0, 0, s);
            ctx.quadraticCurveTo(0, 0, -s, 0);
            ctx.quadraticCurveTo(0, 0, 0, -s);
            ctx.fill();
        } else {
            ctx.beginPath();
            ctx.arc(0, 0, f.r, 0, Math.PI * 2);
            ctx.fillStyle = "#FFFFFF";
            ctx.shadowColor = "rgba(96, 165, 250, 0.65)";
            ctx.shadowBlur = 5;
            ctx.fill();
            ctx.lineWidth = 0.7;
            ctx.strokeStyle = "rgba(147, 197, 253, 0.75)";
            ctx.stroke();
        }
        ctx.restore();
    }

    function tickFx() {
        if (!fxEnabled || document.hidden) {
            rafId = null;
            return;
        }
        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < flakes.length; i++) {
            const f = flakes[i];
            f.swayPhase += 0.015;
            f.y += f.speedY;
            f.x += Math.sin(f.swayPhase) * f.swayAmp;
            f.rot += f.rotSpeed;

            if (f.speedY > 0 && f.y > height + 10) {
                f.y = -10;
                f.x = Math.random() * width;
            } else if (f.speedY < 0 && f.y < -10) {
                f.y = height + 10;
                f.x = Math.random() * width;
            }
            if (f.x > width + 10) f.x = -10;
            if (f.x < -10) f.x = width + 10;

            drawParticle(f);
        }

        rafId = requestAnimationFrame(tickFx);
    }

    function syncFxState() {
        if (toggleBtn) {
            toggleBtn.classList.toggle("off", !fxEnabled);
            toggleBtn.title = fxEnabled ? "Pause Festive Effect" : "Enable Festive Effect";
        }
        if (lightsStrip) {
            lightsStrip.style.display = fxEnabled ? "flex" : "none";
        }
        if (fxEnabled) {
            if (!rafId) rafId = requestAnimationFrame(tickFx);
        } else {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            ctx.clearRect(0, 0, width, height);
        }
    }

    if (toggleBtn) {
        toggleBtn.addEventListener("click", () => {
            fxEnabled = !fxEnabled;
            try { localStorage.setItem("msk_snow_enabled", fxEnabled ? "1" : "0"); } catch {}
            syncFxState();
        });
    }

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && fxEnabled && !rafId) {
            rafId = requestAnimationFrame(tickFx);
        }
    });

    syncFxState();
}

/* ==========================================================================
   19. Customer Wishlist Shortlist (❤️ Save & Send Together on WhatsApp)
   ========================================================================== */
function saveWishlistToStorage() {
    try {
        localStorage.setItem("msk_wishlist_ids", JSON.stringify(Array.from(WISHLIST_IDS)));
    } catch {}
}

function updateWishlistBadgeUI() {
    const badge = document.getElementById("wishlistCountBadge");
    const pill = document.getElementById("wishlistSummaryBtn");
    const count = WISHLIST_IDS.size;
    if (badge) badge.textContent = `(${count})`;
    if (pill) pill.classList.toggle("has-items", count > 0);
}

window.toggleWishlistItem = function(itemId, event) {
    if (event) event.stopPropagation();
    const key = String(itemId);
    if (WISHLIST_IDS.has(key)) {
        WISHLIST_IDS.delete(key);
        showToast("Removed from shortlist");
    } else {
        WISHLIST_IDS.add(key);
        showToast("Added to shortlist ❤️");
    }
    saveWishlistToStorage();
    updateWishlistBadgeUI();
    if (window.rerenderCurrentPortfolio) window.rerenderCurrentPortfolio();
};

function initWishlistModal() {
    const openBtn = document.getElementById("wishlistSummaryBtn");
    const modal = document.getElementById("wishlistModal");
    const closeBtn = document.getElementById("wishlistCloseBtn");
    const clearBtn = document.getElementById("wishlistClearBtn");
    const listEl = document.getElementById("wishlistModalList");
    const sendWaBtn = document.getElementById("wishlistSendWaBtn");

    updateWishlistBadgeUI();
    if (!modal || !openBtn) return;

    function renderWishlistModal() {
        const items = CURRENT_ALL_PORTFOLIO.filter(it => WISHLIST_IDS.has(String(it.id)));
        if (items.length === 0) {
            listEl.innerHTML = `<p style="color: var(--text-muted); text-align: center; padding: 1.5rem 0;">No designs shortlisted yet. Tap ♡ on any design card to save it here!</p>`;
            if (sendWaBtn) sendWaBtn.style.display = "none";
            if (clearBtn) clearBtn.style.display = "none";
            return;
        }

        if (sendWaBtn) sendWaBtn.style.display = "inline-flex";
        if (clearBtn) clearBtn.style.display = "inline-flex";

        listEl.innerHTML = items.map(it => `
            <div class="wishlist-modal-row">
                <img src="${escapeHtml(it.image || "assets/images/logo.jpg")}" alt="${escapeHtml(it.title)}">
                <div style="flex: 1; min-width: 0;">
                    <div style="font-weight: 800; color: var(--color-burgundy); font-size: 0.92rem;">${escapeHtml(it.title)}</div>
                    <div style="font-size: 0.78rem; color: var(--text-muted);">${escapeHtml(it.tag || it.category)}</div>
                </div>
                <button type="button" class="btn btn-sm" style="background: #fee2e2; color: #dc2626;" onclick="toggleWishlistItem('${escapeHtml(it.id)}'); document.getElementById('wishlistSummaryBtn').click();">✕</button>
            </div>
        `).join("");

        const waNum = ACTIVE_STUDIO_CONFIG.whatsappNumber || STUDIO_CONFIG.whatsappNumber;
        const lines = items.map((it, i) => `${i + 1}. ${it.title} (${it.tag || it.category})`).join("\n");
        const msg = `Vanakkam MSK Studio! I shortlisted these designs on your website and would like pricing & customization details:\n━━━━━━━━━━━━━━━━━\n${lines}\n━━━━━━━━━━━━━━━━━`;
        if (sendWaBtn) sendWaBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
    }

    openBtn.addEventListener("click", () => {
        renderWishlistModal();
        modal.classList.add("active");
        document.body.style.overflow = "hidden";
    });

    const closeModal = () => {
        modal.classList.remove("active");
        document.body.style.overflow = "";
    };
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
    if (clearBtn) {
        clearBtn.addEventListener("click", () => {
            WISHLIST_IDS.clear();
            saveWishlistToStorage();
            updateWishlistBadgeUI();
            if (window.rerenderCurrentPortfolio) window.rerenderCurrentPortfolio();
            renderWishlistModal();
        });
    }
}

/* ==========================================================================
   20. Live Order Status Tracker
   ========================================================================== */
function initOrderTracker() {
    const form = document.getElementById("orderTrackForm");
    const input = document.getElementById("orderTrackInput");
    const resultBox = document.getElementById("orderTrackResult");
    if (!form || !input || !resultBox) return;

    const STAGES = [
        "Order Confirmed",
        "Designing",
        "Preview Sent on WhatsApp",
        "Printing & Framing",
        "Shipped / Ready"
    ];

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = input.value.trim();
        if (!code) return;

        resultBox.style.display = "block";
        resultBox.innerHTML = `<p style="color: var(--text-secondary); font-weight: 700;">Checking order status for <strong>${escapeHtml(code.toUpperCase())}</strong>...</p>`;

        const order = window.MSK_STORAGE ? await window.MSK_STORAGE.lookupOrderStatus(code) : null;
        if (!order) {
            resultBox.innerHTML = `
                <div class="order-track-result">
                    <h4 style="color: var(--color-burgundy); margin-bottom: 0.35rem;">Order "${escapeHtml(code.toUpperCase())}" not found</h4>
                    <p style="font-size: 0.88rem; color: var(--text-secondary);">Please check your Order ID or message us directly on WhatsApp for an instant update.</p>
                </div>
            `;
            return;
        }

        const stageIdx = Math.max(0, STAGES.findIndex(s => s.toLowerCase() === String(order.status || "").toLowerCase()));
        const isDelivered = String(order.status || "").toLowerCase() === "delivered";
        const activeIdx = isDelivered ? STAGES.length - 1 : stageIdx;
        const updatedText = order.updatedAt ? new Date(Number(order.updatedAt)).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";

        resultBox.innerHTML = `
            <div class="order-track-result">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
                    <div>
                        <span class="promo-offer-badge" style="margin-bottom: 0.3rem; display: inline-block;">${escapeHtml(order.orderCode)}</span>
                        <h4 style="color: var(--color-burgundy); font-size: 1.12rem;">${escapeHtml(order.itemTitle || "Custom MSK Studio Order")}</h4>
                        ${order.customerName ? `<p style="font-size: 0.84rem; color: var(--text-secondary);">Customer: <strong>${escapeHtml(order.customerName)}</strong></p>` : ""}
                    </div>
                    <div style="text-align: right;">
                        <div style="font-weight: 800; color: #16a34a; font-size: 0.95rem;">${escapeHtml(order.status)}</div>
                        ${updatedText ? `<div style="font-size: 0.76rem; color: var(--text-muted);">Updated: ${escapeHtml(updatedText)}</div>` : ""}
                    </div>
                </div>
                ${order.note ? `<p style="margin-top: 0.7rem; padding: 0.65rem 0.9rem; background: #FFFFFF; border-radius: 8px; font-size: 0.85rem; color: var(--text-primary); border-left: 3px solid var(--color-xanthous);">💬 ${escapeHtml(order.note)}</p>` : ""}
                <div class="order-steps-bar">
                    ${STAGES.map((label, idx) => `
                        <div class="order-step-item ${idx < activeIdx || isDelivered ? "done" : ""} ${idx === activeIdx && !isDelivered ? "current" : ""}">
                            ${idx < activeIdx || isDelivered ? "✓ " : ""}${escapeHtml(label)}
                        </div>
                    `).join("")}
                </div>
            </div>
        `;
    });
}
