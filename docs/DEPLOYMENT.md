# MedVault Deployment Guide

## Architecture

- **Frontend**: Vercel (`client/`)
- **Backend**: Render (`server/`)
- **Database**: MongoDB Atlas
- **Storage**: Cloudflare R2 (Private Bucket)

## 1. MongoDB Atlas Setup

1. Create a free/paid cluster on MongoDB Atlas.
2. Create a database user with read/write privileges.
3. Whitelist your Render backend IPs (or `0.0.0.0/0` with strong credentials).
4. Copy the connection string into `MONGODB_URI`.

## 2. Cloudflare R2 Private Bucket Setup

1. Open Cloudflare Dashboard → **R2** → **Create bucket** (e.g., `medvault-private`).
2. Keep the bucket **private** (do NOT enable public r2.dev access).
3. Create an R2 API Token with **Object Read & Write** scoped to `medvault-private`.
4. Configure CORS on the bucket:
   ```json
   [
     {
       "AllowedOrigins": ["https://your-frontend.vercel.app"],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
5. Set `STORAGE_DRIVER=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_ENDPOINT` on Render.

## 3. Backend Deployment (Render)

1. Connect your GitHub repository to Render as a **Web Service**.
2. Build command: `npm install && npm run build --workspace=server`
3. Start command: `npm run start --workspace=server`
4. Add all environment variables from `.env.example` with `NODE_ENV=production`.
5. Verify `GET /api/health` returns `{ "status": "ok" }`.

## 4. Frontend Deployment (Vercel)

1. Import your repository in Vercel.
2. Root Directory: `client`
3. Build command: `npm run build`
4. Output Directory: `dist`
5. Set `VITE_API_URL=https://your-backend.onrender.com/api`.
