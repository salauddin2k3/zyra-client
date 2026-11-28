# Zyra Demo Store — Client Web Application

The frontend client application for **Zyra Demo Store**, built with **Next.js 16 (App Router)**, **React 19**, and **Tailwind CSS**. It contains the public customer storefront, dynamic checkout and tracking, and fully responsive Admin & Moderator portals.

---

## Key Features & Architecture

### 1. Storefront & Customer Experience
- **Mobile-First Layout:** Designed for seamless mobile shopping, featuring quick navigation and authentic Bengali typography.
- **Hero Slider Section:** Responsive landscape aspect ratio (`aspect-[21/9]`) on mobile viewports (`≤ 768px`) with `object-fit: contain` to prevent promotional text clipping. Eager high-priority loading (`loading="eager"`, `fetchPriority="high"`) on the initial slide eliminates LCP delays.
- **Collapsible Shop Filter Drawer (`< lg`):** Collapsible slide-over drawer on mobile viewports featuring price range sliders, stock status toggles, and active filter count badge.
- **Single-Page Dynamic Checkout:** Guest checkout without mandatory login, Bangladeshi phone format validation (`013`–`019`), delivery location selector (`inside_dhaka`, `dhaka_sub`, `outside_dhaka`), and quantity-based tier pricing.
- **Public Order Tracking (`/track`):** Allows customers to track order progress via Order Number, Tracking Code, or Phone Number with customer PII stripped.
- **Floating WhatsApp Widget:** Fixed circular button (`#25D366`) with official SVG icon and an interactive hover/tap tooltip pill (`"আমাদেরকে WhatsApp করুন"`).

### 2. Admin & Moderator Portals (`/admin` & `/moderator`)
- **Fixed Mobile Top Header (`fixed top-0 left-0 right-0 z-30`):** Pinned at the top during scrolling with the brand avatar, store name, role badge (`ADMIN`/`MODERATOR`), and direct storefront link (`View Store ↗`).
- **Top Offset Padding:** Content container is offset by `padding: 72px 14px 96px !important;` and `pt-16 lg:pt-0` to prevent any header occlusion.
- **Slide-Over Navigation Drawer (`z-50`):** Slide-in navigation drawer with translucent glass backdrop (`bg-white/40 backdrop-blur-[2px]`) and clean white `×` close button (`<X size={22} strokeWidth={2.4} />`).
- **Sticky Bottom Quick-Navigation Bar (`fixed bottom-0 left-0 right-0 z-40`):** Soft light-grey navigation bar (`bg-slate-100/95 backdrop-blur-md border-t border-slate-200`) offering 1-tap thumb navigation between `Dashboard`, `Orders`, `Products` / `Incomplete`, and `Menu`.
- **Responsive Stacked Mobile Cards (`lg:hidden`):** Vertical compact cards replace wide desktop tables across Orders, Incomplete Orders (Leads), Products, and Combos with emerald touch/hover feedback (`transition-all duration-150 hover:border-[#0E8A44]/60 hover:bg-[#0E8A44]/[0.04] active:border-[#0E8A44] active:bg-[#0E8A44]/[0.08] active:scale-[0.995]`).
- **Full-Width Mobile Filter Dropdowns:** `Status` and `Date` range dropdowns automatically expand to full width on mobile viewports.

---

## Brand Colors & Design Tokens

| Token | Hex / Class | Purpose |
|---|---|---|
| **Primary Brand** | `#0E8A44` | Primary buttons, active navigation states, brand accents |
| **Primary Hover** | `#0A6E36` | Button hover and pressed states |
| **Soft Emerald Tint** | `rgba(14, 138, 68, 0.04)` | Card active/hover backgrounds and subtle highlights |
| **WhatsApp Green** | `#25D366` | Floating WhatsApp widget (`hover: #1EBE5D`) |
| **Uniform Borders** | `border border-[#0E8A44]` | Single-color crisp borders (no split or gradient borders) |

---

## Environment Variables (`.env.local`)

Copy `.env.example` to `.env.local`:

```env
# Base URL of the backend API
NEXT_PUBLIC_API_URL=http://localhost:5000

# Customer Support WhatsApp Number (with country code, no +)
NEXT_PUBLIC_WHATSAPP_NUMBER=8801700000000
```

---

## Available Scripts

```bash
# Start local development server on port 3000
npm run dev

# Run TypeScript check and production build
npm run build

# Start production server
npm run start

# Run ESLint check
npm run lint
```
