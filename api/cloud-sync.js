/**
 * MSK STUDIO - Server-Side GitHub Cloud Sync API (/api/cloud-sync)
 * Uses GITHUB_TOKEN from Vercel .env so Admin uploads from ANY phone/device publish live automatically!
 */
const { isRequestAuthenticated, readJsonBody } = require("./_auth");

module.exports = async (req, res) => {
    res.setHeader("Cache-Control", "no-store");

    const token = (process.env.GITHUB_TOKEN || "").trim();
    const repoSlug = (process.env.GITHUB_REPO || "033GUNANIDHI/msk-studio").trim();
    const branch = (process.env.GITHUB_BRANCH || "main").trim();
    const [owner, repo] = repoSlug.split("/");
    const available = Boolean(token && owner && repo);

    if (req.method === "GET") {
        return res.status(200).json({
            ok: true,
            available,
            repo: repoSlug,
            branch
        });
    }

    if (req.method !== "POST") {
        return res.status(405).json({ ok: false, error: "Method not allowed" });
    }

    if (!available) {
        return res.status(400).json({
            ok: false,
            error: "GITHUB_TOKEN is not configured in Vercel Environment Variables."
        });
    }

    // Require Admin .env session when ADMIN_ID/ADMIN_PASSWORD are configured
    const authStatus = isRequestAuthenticated(req);
    if (authStatus.envAuthEnabled && !authStatus.authenticated) {
        return res.status(401).json({
            ok: false,
            error: "Admin login required before publishing to cloud."
        });
    }

    try {
        const body = await readJsonBody(req);
        const headers = {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "MSK-Studio-Cloud-Sync"
        };
        const baseApi = `https://api.github.com/repos/${owner}/${repo}`;

        const fetchLatestHead = async () => {
            const refRes = await fetch(`${baseApi}/git/ref/heads/${branch}?t=${Date.now()}`, {
                headers,
                cache: "no-store"
            });
            if (!refRes.ok) {
                const err = await refRes.json().catch(() => ({}));
                throw new Error(`Could not read GitHub branch (${refRes.status}): ${err.message || "Error"}`);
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

        // Read existing studio-data.json straight from GitHub Contents API
        let cloudSnap = {};
        try {
            const snapRes = await fetch(`${baseApi}/contents/studio-data.json?ref=${branch}&t=${Date.now()}`, {
                headers,
                cache: "no-store"
            });
            if (snapRes.ok) {
                const snapFile = await snapRes.json();
                if (snapFile && snapFile.content) {
                    cloudSnap = JSON.parse(Buffer.from(snapFile.content, "base64").toString("utf8")) || {};
                }
            }
        } catch {}

        const createBlob = async (base64Content) => {
            const bRes = await fetch(`${baseApi}/git/blobs`, {
                method: "POST",
                headers,
                body: JSON.stringify({ content: base64Content, encoding: "base64" })
            });
            if (!bRes.ok) {
                const err = await bRes.json().catch(() => ({}));
                throw new Error(`Failed uploading asset (${bRes.status}): ${err.message || "Error"}`);
            }
            const bData = await bRes.json();
            return bData.sha;
        };

        const treeEntries = [];
        const deletedIds = new Set((body.deletedIds || []).map(Number));
        const itemMap = new Map();

        (cloudSnap.portfolioItems || []).forEach(it => {
            if (!deletedIds.has(Number(it.id))) itemMap.set(Number(it.id), { ...it });
        });
        (body.portfolioItems || []).forEach(it => {
            if (!deletedIds.has(Number(it.id))) itemMap.set(Number(it.id), { ...it });
        });

        const mergedItems = Array.from(itemMap.values()).sort((a, b) => (b.id || 0) - (a.id || 0));
        const cleanedItems = [];

        for (const item of mergedItems) {
            const copy = { ...item };
            if (copy.image && copy.image.startsWith("data:image/")) {
                const m = copy.image.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : m[1] === "gif" ? "gif" : "jpg";
                    const filePath = `assets/uploads/art_${copy.id}_${copy.updatedAt || copy.id}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: filePath, mode: "100644", type: "blob", sha });
                    copy.image = filePath;
                    copy.cloudUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
                }
            }
            cleanedItems.push(copy);
        }

        // Handle logo update if provided as base64
        let finalCustomLogo = cloudSnap.customLogo || null;
        if (body.customLogo && body.customLogo.startsWith("data:image/")) {
            const m = body.customLogo.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
            if (m) {
                const sha = await createBlob(m[2]);
                treeEntries.push({ path: "assets/images/logo.jpg", mode: "100644", type: "blob", sha });
                finalCustomLogo = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/assets/images/logo.jpg?v=${Date.now()}`;
            }
        }

        // Handle Offer Banner & Poster Image
        let mergedOffer = body.offerBanner || cloudSnap.offerBanner || {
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
                    const filePath = `assets/uploads/offer_banner_${Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: filePath, mode: "100644", type: "blob", sha });
                    mergedOffer.image = filePath;
                    mergedOffer.cloudUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
                }
            }
        }

        // Handle Before/After slider
        let mergedBA = body.beforeAfter !== undefined ? body.beforeAfter : (cloudSnap.beforeAfter || null);
        if (mergedBA) {
            mergedBA = { ...mergedBA };
            if (mergedBA.beforeImage && mergedBA.beforeImage.startsWith("data:image/")) {
                const m = mergedBA.beforeImage.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : "jpg";
                    const filePath = `assets/uploads/slider_before_${Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: filePath, mode: "100644", type: "blob", sha });
                    mergedBA.beforeImage = filePath;
                    mergedBA.beforeCloudUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
                }
            }
            if (mergedBA.afterImage && mergedBA.afterImage.startsWith("data:image/")) {
                const m = mergedBA.afterImage.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : "jpg";
                    const filePath = `assets/uploads/slider_after_${Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: filePath, mode: "100644", type: "blob", sha });
                    mergedBA.afterImage = filePath;
                    mergedBA.afterCloudUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
                }
            }
        }

        // Handle Testimonials
        let mergedReviews = Array.isArray(body.testimonials)
            ? body.testimonials
            : (Array.isArray(cloudSnap.testimonials) ? cloudSnap.testimonials : []);
        mergedReviews = await Promise.all(mergedReviews.map(async (rev) => {
            const copy = { ...rev };
            if (copy.avatar && copy.avatar.startsWith("data:image/")) {
                const m = copy.avatar.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
                if (m) {
                    const ext = m[1] === "png" ? "png" : "jpg";
                    const filePath = `assets/uploads/rev_${copy.id || Date.now()}.${ext}`;
                    const sha = await createBlob(m[2]);
                    treeEntries.push({ path: filePath, mode: "100644", type: "blob", sha });
                    copy.avatar = filePath;
                    copy.cloudUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
                }
            }
            return copy;
        }));

        const mergedConfig = {
            ...(cloudSnap.customConfig || {}),
            ...(body.customConfig || {})
        };

        const snapshotPayload = {
            version: 1,
            updatedAt: Date.now(),
            securityKeyHash: body.securityKeyHash !== undefined ? body.securityKeyHash : (cloudSnap.securityKeyHash || null),
            cloudPublic: { owner, repo, branch },
            customLogo: finalCustomLogo,
            customConfig: mergedConfig,
            offerBanner: mergedOffer,
            beforeAfter: mergedBA,
            testimonials: mergedReviews,
            portfolioItems: cleanedItems
        };

        const jsonBlobSha = await createBlob(Buffer.from(JSON.stringify(snapshotPayload, null, 2), "utf8").toString("base64"));
        treeEntries.push({ path: "studio-data.json", mode: "100644", type: "blob", sha: jsonBlobSha });

        if (body.dataJsContent) {
            const dataJsSha = await createBlob(Buffer.from(String(body.dataJsContent), "utf8").toString("base64"));
            treeEntries.push({ path: "js/data.js", mode: "100644", type: "blob", sha: dataJsSha });
        }

        // Atomic Commit with 422 Non-Fast-Forward Retry
        let newCommitData = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            const { commitSha, treeSha } = await fetchLatestHead();
            const treeRes = await fetch(`${baseApi}/git/trees`, {
                method: "POST",
                headers,
                body: JSON.stringify({ base_tree: treeSha, tree: treeEntries })
            });
            if (!treeRes.ok) {
                const err = await treeRes.json().catch(() => ({}));
                throw new Error(`Tree failed (${treeRes.status}): ${err.message || "Error"}`);
            }
            const treeData = await treeRes.json();

            const commitRes = await fetch(`${baseApi}/git/commits`, {
                method: "POST",
                headers,
                body: JSON.stringify({
                    message: body.commitMessage || "Update via MSK Studio Mobile/Web Admin",
                    tree: treeData.sha,
                    parents: [commitSha]
                })
            });
            if (!commitRes.ok) {
                const err = await commitRes.json().catch(() => ({}));
                throw new Error(`Commit failed (${commitRes.status}): ${err.message || "Error"}`);
            }
            newCommitData = await commitRes.json();

            const patchRes = await fetch(`${baseApi}/git/refs/heads/${branch}`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({ sha: newCommitData.sha })
            });
            if (patchRes.ok) break;
            if (patchRes.status === 422 && attempt < 2) continue;

            const err = await patchRes.json().catch(() => ({}));
            throw new Error(`Branch update failed (${patchRes.status}): ${err.message || "Error"}`);
        }

        return res.status(200).json({
            ok: true,
            synced: true,
            commitSha: newCommitData.sha,
            snapshot: snapshotPayload
        });
    } catch (err) {
        return res.status(500).json({
            ok: false,
            error: err.message || "Server cloud sync failed"
        });
    }
};
