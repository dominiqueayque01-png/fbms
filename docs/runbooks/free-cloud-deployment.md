# Free Cloud Deployment Guide (₱0/month — No Credit Card Needed)

Deploy FBMS online so you can use it at the **tindahan**, at **home**, and at **Balintawak market** without leaving your home PC turned on.

## Free Stack Overview
| Part | Free Provider | Permanent Free Tier Limits |
| --- | --- | --- |
| **PostgreSQL Database** | **Neon** (`neon.tech`) | Permanent free tier (does NOT expire after 30 days), 1 GB storage, 100 CU-hours/mo, scales to zero after 5 min idle |
| **Backend API (NestJS)** | **Render** (`render.com`) | Free Web Service (750 hrs/mo, 512 MB RAM, sleeps after 15 min idle unless pinged) |
| **Frontend Website (React)** | **Vercel** (`vercel.com`) | Free Hobby plan, automatic HTTPS, fast global CDN |
| **Keep-Awake Pinger (Optional)** | **UptimeRobot** (`uptimerobot.com`) | Free 5-min/10-min ping to `/api/v1/health/live` (keeps Render awake with **zero** Neon database queries!) |

---

## Step 1: Push Your Code to a Private GitHub Repository
1. Create a free account at [github.com](https://github.com) and create a new **Private** repository named `fbms`.
2. In your `c:\Users\gamer\Desktop\FBMS` terminal:
   ```powershell
   git add .
   git commit -m "Prepare FBMS for free cloud deployment"
   git branch -M main
   git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/fbms.git
   git push -u origin main
   ```
   *(Make sure `.env` and `.env.local` are ignored — `.gitignore` already excludes them.)*

---

## Step 2: Create Your Free PostgreSQL Database on Neon
1. Go to [neon.tech](https://neon.tech) and sign up with GitHub (no credit card required).
2. Click **New Project**:
   - Name: `fbms-prod`
   - Region: **Singapore (ap-southeast-1)** (closest & fastest for the Philippines!)
3. Copy the **Connection String** (`postgresql://neondb_owner:...@ep-...aws.neon.tech/neondb?sslmode=require`). Save it safely—you'll paste it into Render next.

---

## Step 3: Deploy the Frontend on Vercel (Get Your HTTPS URL First)
1. Go to [vercel.com](https://vercel.com) and sign in with GitHub.
2. Click **Add New → Project** and import your `fbms` repo.
3. Configure:
   - **Root Directory:** click Edit and select `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Click **Deploy** (we'll add the backend URL right after Step 4, then redeploy once).
5. Note your Vercel URL, e.g.: `https://fbms-xxxx.vercel.app`.

---

## Step 4: Deploy the Backend on Render
1. Go to [render.com](https://render.com) and sign in with GitHub.
2. Click **New + → Web Service** and connect your `fbms` repo.
3. Configure:
   - **Name:** `fbms-backend`
   - **Region:** **Singapore**
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `npm run start:render`
   - **Instance Type:** **Free**
4. Under **Environment Variables**, add:
   - `NODE_ENV` = `production`
   - `APP_ENV` = `production`
   - `APP_TIMEZONE` = `Asia/Manila`
   - `DATABASE_URL` = *(paste your Neon connection string from Step 2)*
   - `DB_SSL` = `true`
   - `DB_SSL_REJECT_UNAUTHORIZED` = `true`
   - `JWT_SECRET` = *(a random 40+ character string — e.g. random letters & numbers, no word "secret")*
   - `JWT_EXPIRES_IN` = `8h`
   - `CORS_ALLOWED_ORIGINS` = `https://fbms-xxxx.vercel.app` *(your exact Vercel URL from Step 3, no trailing slash)*
   - `SWAGGER_ENABLED` = `false`
5. Click **Create Web Service**.
   - Render will build the backend, automatically run all PostgreSQL migrations on Neon, seed system roles/units, and start the server!
6. Once it says **Live**, note your Render URL, e.g.: `https://fbms-backend.onrender.com`.
   - Test in browser: `https://fbms-backend.onrender.com/api/v1/health/ready` → should return `{"status":"ready","database":"connected",...}`.

---

## Step 5: Connect Vercel Frontend to Render Backend
1. Open your project in **Vercel → Settings → Environment Variables**.
2. Add:
   - `VITE_API_BASE_URL` = `https://fbms-backend.onrender.com/api/v1`
   - `VITE_WS_URL` = `https://fbms-backend.onrender.com`
   - `VITE_APP_ENV` = `production`
   - `VITE_APP_TIMEZONE` = `Asia/Manila`
3. Go to **Deployments** in Vercel and click **Redeploy** on the latest deployment.

---

## Step 6: Copy Your 32 Karinderya Dishes, 4 Sari-Sari Products & Login Account to Neon
You don't need to re-type any of your dishes or products! With your local PostgreSQL running on your PC, run this once from `c:\Users\gamer\Desktop\FBMS\backend`:

```powershell
$env:CLOUD_DATABASE_URL="PASTE_YOUR_NEON_CONNECTION_STRING_HERE"
node scripts/copy-local-to-cloud.mjs
```

That copies your existing **Admin login**, **32 Karinderya dishes**, **4 Sari-Sari Store products**, and **4 Balintawak Always staples** straight into Neon!

---

## Step 7 (Optional, Free): Prevent Render Cold-Start Delay
On Render's free tier, the backend sleeps after 15 minutes of inactivity (taking ~30–45s to wake up).
To keep it snappy all day for **₱0**:
1. Create a free account at [uptimerobot.com](https://uptimerobot.com) or [cron-job.org](https://cron-job.org).
2. Add an HTTP `GET` monitor pointing to:
   `https://fbms-backend.onrender.com/api/v1/health/live`
3. Set the interval to **10 minutes**.
   - Because `/health/live` does **not** query PostgreSQL, Render stays awake **while Neon still sleeps when idle** (preserving your free Neon hours!).

---

## Step 8: Install Like an App on Phones at the Tindahan
1. Open `https://fbms-xxxx.vercel.app` in **Chrome (Android)** or **Safari (iPhone)**.
2. Tap **Menu (⋮) → Add to Home screen** (Android) or **Share → Add to Home Screen** (iPhone).
3. Log in with your usual username and password—you can now turn off your home PC completely!
