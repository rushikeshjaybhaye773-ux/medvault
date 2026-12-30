import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  PORT: parseInt(process.env.PORT || '5000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  API_URL: process.env.API_URL || 'http://localhost:5000',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  COOKIE_DOMAIN: process.env.COOKIE_DOMAIN || undefined,
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medvault',

  JWT_ACCESS_SECRET:
    process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-production-32chars',
  JWT_REFRESH_SECRET:
    process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production-32chars',
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // Storage Driver: "local" (default for dev) | "b2" (Backblaze B2 S3-compatible)
  STORAGE_DRIVER: (process.env.STORAGE_DRIVER === 'b2' ? 'b2' : 'local') as 'local' | 'b2',
  UPLOADS_DIR: process.env.UPLOADS_DIR || path.resolve(process.cwd(), 'uploads'),

  // Backblaze B2 Object Storage (Private Bucket)
  B2_ENDPOINT: process.env.B2_ENDPOINT || '',
  B2_REGION: process.env.B2_REGION || '',
  B2_BUCKET: process.env.B2_BUCKET || '',
  B2_KEY_ID: process.env.B2_KEY_ID || '',
  B2_APPLICATION_KEY: process.env.B2_APPLICATION_KEY || '',

  // 10 GB default = 10 * 1024 * 1024 * 1024
  MAX_STORAGE_BYTES: parseInt(process.env.MAX_STORAGE_BYTES || '10737418240', 10),
  // 2 GB max individual file = 2 * 1024 * 1024 * 1024
  MAX_FILE_SIZE_BYTES: parseInt(process.env.MAX_FILE_SIZE_BYTES || '2147483648', 10),
  SIGNED_URL_EXPIRY_SECONDS: parseInt(process.env.SIGNED_URL_EXPIRY_SECONDS || '300', 10),

  SMTP_ENABLED: process.env.SMTP_ENABLED === 'true',
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587', 10),
  SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || 'MedVault <noreply@medvault.local>',

  GOOGLE_OAUTH_ENABLED: process.env.GOOGLE_OAUTH_ENABLED === 'true',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
};
