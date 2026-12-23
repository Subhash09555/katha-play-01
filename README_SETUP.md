# KathaPlay — Full-Stack Setup Guide

This workspace contains:
- **Frontend (root):** React + Vite PWA wired to the real API via `src/services/api.js`.
- **Backend (`/backend`):** Node.js + Express (ES Modules) + MongoDB (Mongoose) + Cloudflare R2 + Razorpay modular monolith.

---

## 1. Backend Setup (`/backend`)

1. Copy the environment template:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Fill in your credentials in `backend/.env`:
   - `MONGO_URI` — MongoDB Atlas connection string
   - `JWT_SECRET` — Strong random string (e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
   - `FRONTEND_URL` — `http://localhost:3000` (comma-separate multiple origins in production)
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
3. Install dependencies & seed the initial catalogue + admin account:
   ```bash
   cd backend
   npm install
   npm run seed
   ```
   > Default seeded admin (override with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`):
   > `admin@kathaplay.in` / `Admin@12345`
4. Start the backend server:
   ```bash
   npm run dev
   ```
   The API will run at `http://localhost:5000/api` (health check: `GET /api/health`).

---

## 2. Frontend Setup (root)

1. Copy the root environment template:
   ```bash
   cp .env.example .env
   ```
   Ensure `VITE_API_URL=http://localhost:5000/api` is set.
2. Install dependencies (if needed) and start Vite:
   ```bash
   npm install
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## 3. Cloudflare R2 CORS Configuration (Required)

Because the Admin Studio uploads MP4 files **directly from the browser** to Cloudflare R2 using a presigned `PUT` URL, and `<video>` streams locked episodes using 15-minute presigned `GET` URLs, keep your R2 bucket **private** and apply this CORS policy in **Cloudflare Dashboard → R2 → Your Bucket → Settings → CORS Policy**:

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://your-production-domain.com"
    ],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Range"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Range", "Accept-Ranges"],
    "MaxAgeSeconds": 3600
  }
]
```

Notes:
- Keep **Public Access disabled** on the R2 bucket; playback URLs are issued exclusively by `GET /api/episodes/:id/play` for 15 minutes (`900s`).
- `Range`, `Content-Range`, and `Accept-Ranges` headers enable smooth video seeking in HTML5 `<video>`.

---

## 4. Razorpay Webhook Setup

Configure a webhook in **Razorpay Dashboard → Settings → Webhooks**:
- **Webhook URL:** `https://your-api-domain.com/api/payments/webhook`
- **Secret:** Same value as `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`
- **Active Events:** `payment.captured`, `payment.failed`

The webhook route is mounted with `express.raw({ type: 'application/json' })` **before** `express.json()` so HMAC-SHA256 signature verification runs on the exact raw payload bytes.

---

## 5. Key API Endpoints

| Area | Method & Path | Auth |
| --- | --- | --- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login` | Public |
| Auth | `GET /api/auth/me`, `POST /api/auth/watchlist/toggle` | Bearer JWT |
| Catalogue | `GET /api/series`, `GET /api/series/:id` | Public (no `r2ObjectKey` exposed) |
| Playback | `GET /api/episodes/:id/play` | Optional JWT (free YT) / Required for locked R2 |
| Ad Unlock | `POST /api/episodes/:id/ad-unlock` | Bearer JWT (max 2/day IST, `429` if exceeded) |
| History | `GET /api/history`, `POST /api/history` | Bearer JWT |
| Payments | `POST /api/payments/create-order`, `POST /api/payments/verify` | Bearer JWT |
| Webhook | `POST /api/payments/webhook` | Raw HMAC-SHA256 |
| Admin | `GET /api/admin/stats`, `POST /api/admin/series`, `POST /api/admin/episodes`, `POST /api/admin/upload-signature`, `POST /api/admin/r2-upload-url` | Bearer JWT (`requireStaff` / `requireAdmin`) |

---

## 6. Production Deployment (Cloudflare Pages + Render / AWS EC2)

### Frontend → Cloudflare Pages
1. Connect this Git repository in **Cloudflare Dashboard → Workers & Pages → Create → Pages**.
2. Build settings:
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Environment variables:
   - `VITE_API_URL=https://your-backend-url.onrender.com/api`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
4. Add your Cloudflare Pages domain (`your-app.pages.dev`) to **Firebase Console → Authentication → Settings → Authorized domains**.

### Backend → Render (using `render.yaml`)
1. In **Render Dashboard → New → Blueprint**, select this repo (`render.yaml` is pre-configured with `rootDir: backend`).
2. Fill in the prompted secrets (`MONGO_URI`, `FRONTEND_URL=https://your-app.pages.dev`, `FIREBASE_*`, `CLOUDINARY_*` or `IMAGEKIT_*`, `RAZORPAY_*`, and optional `R2_*`).
3. Ensure `FRONTEND_URL` matches your exact frontend origin (comma-separate multiple origins if needed).
4. Point Razorpay Webhooks to `https://your-backend-url.onrender.com/api/payments/webhook`.

### Alternative Backend → AWS EC2
```bash
cd backend
npm install --omit=dev
cp .env.example .env   # populate production secrets
npm install -g pm2
pm2 start server.js --name kathaplay-api
pm2 save
```
Put Nginx or Caddy in front with HTTPS and proxy `/api` to `http://127.0.0.1:5000`.
