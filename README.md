# 🎨 MSK STUDIO - Official Creative Agency Website

A luxury, high-performance website crafted specifically for **MSK STUDIO** (`@__msk__studio__`), featuring the official gold-embossed emblem logo, **Xanthous & Burgundy (HEX: #F8B739 & #770014)** luxury theme, responsive CSS animations, interactive Before & After transformation slider, and a dedicated **No-Code Admin Panel** (`admin.html`) to upload, edit, and update designs and customize the site directly from your browser!

---

## 🚀 Quick Start (எப்படி Run பண்ணனும்)

### Method 1: Direct Double Click (No Setup Needed!)
1. Open the folder `msk-studio`.
2. Double click **`index.html`** (Customer View) or **`admin.html`** (Admin Management Panel).
3. It will open instantly in your default web browser (Chrome, Edge, Firefox, Brave, etc.).

### Method 2: Local Web Server (Optional)
```bash
cd msk-studio
python -m http.server 8000
```
Then visit `http://localhost:8000` in your browser.

---

## ⚙️ Admin Panel (Code இல்லாம File Upload, Edit & Update பண்ண)

Neenga code edit பண்ணாமலே unga browser-la irundhu direct-ah photos, frame designs, posters, and flex banners upload panna **Admin Panel** ready-ah irukku!

### Direct Access (No PIN Overlay):
- Open **`admin.html`** in your browser (or click the "Admin ⚙️" link in the website header/footer/mobile bar).
- **Direct Access**: PIN overlay was removed as per request for immediate seamless access to the dashboard.

### Features inside Admin Panel:
- 📤 **Upload Artwork (No Code)**:
  - Drag & drop or select any image file (JPG, PNG, WEBP).
  - Auto-detects true image dimensions (e.g. 1080x1350 px).
  - Choose category (Frames, Posters, Flex, AI Videos, Digital Art, Video Editing).
  - Set aspect ratio preference: "Natural & True Size" (no distortion/cropping).
  - Click **"Publish to Website Now 🚀"** -> Item is saved instantly to IndexedDB and visible on `index.html`!
- ✏️ **Edit & Update Existing Items**:
  - In the "🖼️ Manage Items" tab, click **"✏️ Edit & Update"** on any artwork.
  - Automatically loads the title, category, tags, badges, notes, and image into the upload form with an active Editing Banner.
  - You can update text details, replace the picture, or keep the existing image, then click **"Save & Update Artwork 💾"**.
  - Built-in presets can also be edited and saved as custom artwork!
- 🖼️ **Manage Items**:
  - View all items currently in your portfolio.
  - 1-click **Edit** button and **Delete** button for any uploaded design.
- ⚙️ **Logo & Contact Info**:
  - Displays your official circular gold MSK Studio logo (`assets/images/logo.jpg`).
  - Upload a new logo anytime without code editing!
  - Change WhatsApp number (`+91 95851 33671`), phone display, and Instagram handle.
- 💾 **1-Click "Export updated data.js"**:
  - When you are ready to host/deploy your website to Netlify/Vercel, click this button to download the updated `data.js` file so your uploads become permanent anywhere!
- 📱 **Mobile Simulator**:
  - Preview your site inside a virtual smartphone frame to see how it looks to your mobile visitors.

---

## 🖼️ Explore Our Work Showcase (6-Grid & Pagination)

- **Strict 6-Grid Limit**: Showcase displays a clean 6 items per page to prevent excessively long pages.
- **Interactive Pagination**: Customers can click "Next ❯", "❮ Prev", or page numbers (1, 2, 3...) to browse your full catalogue.
- **Natural Dimensions**: All frames, posters, and flex designs are displayed in their true proportions without forced stretching.
- **Fullscreen Lightbox**: Tap on any artwork for a high-resolution detailed view with direct "Order this Design on WhatsApp" button.

---

## 🎨 Luxury Xanthous & Burgundy Theme (Reference Colors)

- **Primary Xanthous Yellow / Warm Gold**: `#F8B739`
- **Royal Wine Burgundy**: `#770014`
- **Deep Velvet Wine**: `#4E000D`
- **Warm Alabaster Background**: `#FFFDF9`

---

## 📱 Mobile-First Features (Mobile View)

- **Mobile Sticky Bottom Action Bar**: Fast 1-touch access to Gallery, Price Calculator, WhatsApp Order, and Calling.
- **Horizontal Swipe Filter Pills**: Smooth touch scrolling across service categories on smartphone screens.
- **Responsive Mobile Navigation Drawer**: Sleek glassmorphic drawer with quick links and call-to-actions.

---

## 🌐 How to Deploy on Vercel with Instant Multi-Device Supabase Sync

1. **Create a Free Supabase Project**:
   - Sign in at [supabase.com](https://supabase.com) and create a new project.
   - Open **SQL Editor → New Query**, paste the contents of `supabase-setup.sql`, and click **Run**.
   - Go to **Project Settings → API** and copy your **Project URL** (`SUPABASE_URL`) and **`service_role` secret key** (`SUPABASE_SERVICE_ROLE_KEY`).
2. **Deploy to Vercel**:
   - Push this folder to GitHub and import it in [vercel.com](https://vercel.com).
   - In **Vercel Dashboard → Project Settings → Environment Variables**, add:
     - `SUPABASE_URL`
     - `SUPABASE_SERVICE_ROLE_KEY`
     - `ADMIN_ID` (your Admin username)
     - `ADMIN_PASSWORD` (your strong Admin password)
     - `ADMIN_SESSION_SECRET` (any long random string)
   - Click **Redeploy**.
3. **Instant Multi-Device Admin**:
   - Open `https://your-site.vercel.app/admin.html` on any phone or PC, log in with `ADMIN_ID` & `ADMIN_PASSWORD`, and every upload/edit/delete/offer/review goes live for all customers in under 1 second (no GitHub token required!).
