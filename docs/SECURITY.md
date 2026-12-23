# MedVault Security Checklist

- **No Public Registration**: Accounts are created exclusively by Super Admin or Admin.
- **Password Security**: `bcryptjs` (cost factor 12), forced password change on first login, brute-force lockout after 5 failed attempts.
- **Session Security**: Short-lived JWT access tokens + rotating refresh tokens stored as SHA-256 hashes in MongoDB. Tokens are transmitted via `HttpOnly`, `Secure` (production) cookies. Sessions can be revoked instantly by the user or admin.
- **Authorization**: Deny-by-default RBAC enforced on every backend route. Never rely solely on frontend UI hiding.
- **File Security**: Dangerous executable and active web extensions (`.exe`, `.sh`, `.html`, `.svg`, `.php`, `.js`, etc.) are blocked.
- **Private Storage**: Cloudflare R2 bucket stays private. Short-lived presigned URLs are generated only after backend authorization checks.
- **Medical Privacy**: Users must confirm medical images are de-identified before upload.
- **Known Limitations**: Already-issued signed URLs remain usable until their configured expiry (default 5 minutes). Previously downloaded copies cannot be remotely recalled.
