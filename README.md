# MedVault – Private MD Learning Portal

> **Learn, Share, Collaborate Securely.**

MedVault is a private, invite-only full-stack postgraduate medical learning and content-sharing platform built for MD students and faculty.

## Key Features

- **Invite-Only Auth & Security**: JWT access/refresh token rotation in HTTP-only cookies, bcrypt password hashing, revocable sessions, forced first-login password change, rate limiting, Helmet, strict CORS, and audit logs.
- **Role-Based & Granular Access Control**: `super_admin`, `admin`, and `student` roles with 13 individual deny-by-default permissions (`canViewVideos`, `canUploadVideos`, `canDownloadVideos`, etc.).
- **Cloud Storage (Cloudflare R2 + Local Dev Fallback)**: Private S3-compatible bucket with presigned PUT/GET URLs, multipart uploads for large videos, quota reservation (10 GB default, scalable to 100 GB–500 GB+), orphan detection, and stale session cleanup.
- **Rich Media Viewers**: Custom HTML5 video player (speed control, ±10s seek, PiP, fullscreen, resume watching, signed URL renewal, optional username watermark), image gallery lightbox with zoom & navigation, and integrated PDF viewer.
- **Dark / Light / System Theme**: Flash-free theme initialization with `localStorage` and database persistence.
- **Admin Control Center**: User management, granular permission toggles, upload approvals, storage monitoring, Recharts analytics, and audit logs.

## Monorepo Structure

```text
medvault/
├── client/          # React 19 + TypeScript + Vite + Tailwind CSS
├── server/          # Node.js + Express + TypeScript + Mongoose + AWS S3 SDK (R2)
├── e2e/             # End-to-end test directory
├── docs/            # Deployment & security documentation
├── .github/         # GitHub Actions CI workflow
├── .env.example     # Environment variable template
├── Dockerfile
└── docker-compose.yml
```

## Quick Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and configure `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and optionally Cloudflare R2 credentials (`STORAGE_DRIVER=local` works out-of-the-box for local development).
3. **Create the initial Super Admin**:
   ```bash
   npm run seed:superadmin
   ```
4. **Run dev servers (frontend + backend)**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000/api`
   - Health check: `http://localhost:5000/api/health`

## Scripts

- `npm run dev` — Start both server and client in dev mode.
- `npm run build` — Build both server and client for production.
- `npm run typecheck` — Run TypeScript type checking across workspaces.
- `npm run test` — Run Vitest unit tests on server and client.
- `npm run seed:superadmin` — Interactively create the initial Super Admin account.

## Documentation

- [Deployment Guide](docs/DEPLOYMENT.md)
- [Security Guide](docs/SECURITY.md)
