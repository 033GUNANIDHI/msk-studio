/**
 * MSK STUDIO - Interactive Features & Dynamic Engine
 */

let ACTIVE_STUDIO_CONFIG = typeof STUDIO_CONFIG !== "undefined" ? { ...STUDIO_CONFIG } : {};

document.addEventListener("DOMContentLoaded", async () => {
    initHeader();
    initParticleCanvas();
    initTypewriter();
    initServices();
    initBeforeAfterSlider();
    await initStudioConfigLinks();
    await initPortfolio();
    initHeroSlideshow();
    initPriceEstimator();
    initTestimonials();
    initFaqAccordion();
    initLightbox();
    initInquiryForm();
    initTiltEffect();
});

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
        } catch (e) {
            console.warn("Cloud snapshot skipped:", e);
        }

        const localConfig = (await window.MSK_STORAGE.getSetting("customConfig", {})) || {};
        customConfig = {
            ...((cloudSnap && cloudSnap.customConfig) || {}),
            ...localConfig
        };

        const localLogo = await window.MSK_STORAGE.getSetting("customLogo", null);
        customLogo = localLogo || (cloudSnap && cloudSnap.customLogo) || null;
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
    if (!container || !SERVICES_DATA) return;

    const iconMap = {
        frame: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
        layout: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>`,
        maximize: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`,
        cpu: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>`,
        palette: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
        film: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/></svg>`
    };

    const checkIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;

    container.innerHTML = SERVICES_DATA.map(s => `
        <div class="service-card" data-service-id="${s.id}">
            <div class="service-card-top">
                <div class="service-header-row">
                    <div class="service-icon-wrap">${iconMap[s.icon] || iconMap.frame}</div>
                    <span class="service-badge">${s.badge}</span>
                </div>
                <h3 class="service-title">${s.title}</h3>
                <p class="service-desc">${s.desc}</p>
                <ul class="service-highlights">
                    ${s.highlights.map(h => `<li>${checkIcon} ${h}</li>`).join("")}
                </ul>
            </div>
            <div class="service-footer">
                <div class="price-tag">
                    <span class="price-label">Starts From</span>
                    <span class="price-val">${s.startingPrice}</span>
                </div>
                <button class="btn btn-secondary btn-sm" onclick="selectServiceForCalculator('${s.id}')">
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

    // Load custom uploads from Cloud Snapshot + local storage
    let cloudItems = [];
    let localItems = [];
    let deletedIds = new Set();

    if (window.MSK_STORAGE) {
        try {
            const cloudSnap = await window.MSK_STORAGE.loadCloudSnapshot();
            if (cloudSnap && Array.isArray(cloudSnap.portfolioItems)) {
                cloudItems = cloudSnap.portfolioItems;
            }
            localItems = await window.MSK_STORAGE.getAllPortfolio();
            const delList = (await window.MSK_STORAGE.getSetting("deletedCloudIds", [])) || [];
            deletedIds = new Set(delList.map(Number));
        } catch (e) {
            console.warn("Storage load:", e);
        }
    }

    const defaultItems = typeof PORTFOLIO_ITEMS !== "undefined" ? PORTFOLIO_ITEMS : [];

    // Deduplicate: Local edits > Cloud items > Built-in presets
    const mergedMap = new Map();
    localItems.forEach(item => {
        if (!deletedIds.has(Number(item.id))) {
            mergedMap.set(String(item.id), { ...item, isCustom: true });
        }
    });
    cloudItems.forEach(item => {
        const key = String(item.id);
        if (!deletedIds.has(Number(item.id)) && !mergedMap.has(key)) {
            mergedMap.set(key, { ...item, isCustom: true });
        }
    });
    defaultItems.forEach(item => {
        const key = String(item.id);
        if (!mergedMap.has(key)) {
            mergedMap.set(key, { ...item, isCustom: false });
        }
    });

    CURRENT_ALL_PORTFOLIO = Array.from(mergedMap.values());

    function renderItems(filter = "all", page = 1) {
        currentFilterCategory = filter;
        currentPortfolioPage = page;

        const filtered = filter === "all" 
            ? CURRENT_ALL_PORTFOLIO 
            : CURRENT_ALL_PORTFOLIO.filter(item => item.category === filter);

        if (filtered.length === 0) {
            grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 3.5rem 1.5rem; background: #FFFFFF; border: 2px dashed rgba(119,0,20,0.18); border-radius: 18px;">
                <h4 style="color: var(--color-burgundy); font-size: 1.25rem; margin-bottom: 0.5rem;">No artworks in this category yet</h4>
                <p style="color: var(--text-muted); font-size: 0.92rem; margin-bottom: 1.2rem;">Upload your customized frames, posters, or flex designs via the Admin Panel!</p>
                <a href="admin.html" class="btn btn-secondary btn-sm">Open Admin Panel ⚙️</a>
            </div>`;
            if (paginationContainer) paginationContainer.innerHTML = "";
            return;
        }

        const totalPages = Math.ceil(filtered.length / PORTFOLIO_PAGE_SIZE) || 1;
        if (currentPortfolioPage > totalPages) currentPortfolioPage = 1;

        // Slice strictly to 6 items per view
        const startIdx = (currentPortfolioPage - 1) * PORTFOLIO_PAGE_SIZE;
        const pageItems = filtered.slice(startIdx, startIdx + PORTFOLIO_PAGE_SIZE);

        grid.innerHTML = pageItems.map(item => `
            <div class="portfolio-item ${item.ratio ? 'ratio-' + item.ratio : 'ratio-auto'}" onclick="openLightbox('${item.id}')">
                <div class="portfolio-img-wrap ${item.ratio ? 'ratio-' + item.ratio : 'ratio-auto'}">
                    <img src="${item.image}" ${item.cloudUrl ? `onerror="if(this.src !== '${item.cloudUrl}') this.src='${item.cloudUrl}';"` : ''} alt="${item.title}" loading="lazy">
                    <span class="portfolio-tag-pill">${item.tag || 'MSK Art'}</span>
                    <span class="portfolio-badge-pill">${item.badge || 'Featured'}</span>
                    <div class="portfolio-overlay">
                        <h4 class="portfolio-title">${item.title}</h4>
                        <p class="portfolio-subtitle">${item.subtitle || ''}</p>
                        <div class="portfolio-actions">
                            <span class="btn btn-secondary btn-sm" style="font-size: 0.8rem; padding: 0.45rem 1rem;">Full View 🔍</span>
                        </div>
                    </div>
                </div>
                <div class="portfolio-card-meta">
                    <div class="portfolio-card-meta-text">
                        <h4 class="portfolio-card-meta-title">${item.title}</h4>
                        <p class="portfolio-card-meta-sub">${item.subtitle || item.tag || 'MSK Studio Creation'}</p>
                    </div>
                    <span class="portfolio-card-zoom-pill" aria-hidden="true">🔍</span>
                </div>
            </div>
        `).join("");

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
            tag: "Digital Art"
        }];

    track.innerHTML = slidesData.map((item, idx) => `
        <div class="hero-slide ${idx === 0 ? "active" : ""}" data-id="${item.id}" onclick="openLightbox('${item.id}')">
            <img src="${item.image}" ${item.cloudUrl ? `onerror="if(this.src !== '${item.cloudUrl}') this.src='${item.cloudUrl}';"` : ""} alt="${item.title || "MSK Studio Artwork"}">
        </div>
    `).join("");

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
    const itemSummaryService = document.getElementById("summaryServiceName");
    const itemSummaryOption = document.getElementById("summaryOptionName");
    const itemSummaryFinish = document.getElementById("summaryFinishName");
    const waOrderBtn = document.getElementById("btnOrderWhatsApp");

    if (!serviceSelect || !optionSelect || !finishSelect) return;

    // Populate service select options
    serviceSelect.innerHTML = Object.keys(ESTIMATOR_PRESETS).map(key => `
        <option value="${key}">${ESTIMATOR_PRESETS[key].name}</option>
    `).join("");

    function updateOptions() {
        const currentServiceKey = serviceSelect.value;
        const preset = ESTIMATOR_PRESETS[currentServiceKey];

        // Options
        optionSelect.innerHTML = preset.options.map((opt, idx) => `
            <option value="${idx}" data-price="${opt.addPrice}">${opt.label}</option>
        `).join("");

        // Finishes
        finishSelect.innerHTML = preset.finishes.map((f, idx) => `
            <option value="${idx}" data-price="${f.addPrice}">${f.label}</option>
        `).join("");

        calculateTotal();
    }

    function calculateTotal() {
        const currentServiceKey = serviceSelect.value;
        const preset = ESTIMATOR_PRESETS[currentServiceKey];

        const optSelected = optionSelect.options[optionSelect.selectedIndex];
        const finishSelected = finishSelect.options[finishSelect.selectedIndex];

        const base = preset.basePrice;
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

        const total = base + optAdd + finishAdd + addOns;

        // Animate counter
        if (priceDisplay) {
            priceDisplay.textContent = total.toLocaleString("en-IN");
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
🎁 Extras: ${addOnsList.length > 0 ? addOnsList.join(", ") : "Standard"}
💰 Estimated Total: ₹${total.toLocaleString("en-IN")}
━━━━━━━━━━━━━━━━━
Please guide me on sending photos/files and payment details!`;

            const waLink = `https://wa.me/${ACTIVE_STUDIO_CONFIG.whatsappNumber || STUDIO_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
            waOrderBtn.href = waLink;
        }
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
   9. Testimonials Carousel / Grid
   ========================================================================== */
function initTestimonials() {
    const container = document.getElementById("testimonialsGrid");
    if (!container || !TESTIMONIALS_DATA) return;

    container.innerHTML = TESTIMONIALS_DATA.map(t => `
        <div class="testimonial-card">
            <div class="rating-stars">${"★".repeat(t.rating)}</div>
            <p class="testimonial-quote">"${t.text}"</p>
            <div class="testimonial-author">
                <img src="${t.avatar}" alt="${t.name}" class="author-avatar" loading="lazy">
                <div class="author-info">
                    <h4>${t.name}</h4>
                    <p>${t.role}</p>
                </div>
            </div>
        </div>
    `).join("");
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
    const imgEl = document.getElementById("lightboxImg");
    const titleEl = document.getElementById("lightboxTitle");
    const tagEl = document.getElementById("lightboxTag");
    const orderBtn = document.getElementById("lightboxOrderBtn");
    
    const item = CURRENT_ALL_PORTFOLIO.find(p => String(p.id) === String(itemId)) || 
                 (typeof PORTFOLIO_ITEMS !== "undefined" ? PORTFOLIO_ITEMS.find(p => String(p.id) === String(itemId)) : null);

    if (modal && item) {
        imgEl.onerror = item.cloudUrl ? () => { if (imgEl.src !== item.cloudUrl) imgEl.src = item.cloudUrl; } : null;
        imgEl.src = item.image;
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
    if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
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
