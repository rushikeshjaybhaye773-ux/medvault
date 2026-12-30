import fs from 'fs/promises';
import path from 'path';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';

const UPLOADS_ROOT = path.resolve(env.UPLOADS_DIR);

export function generateObjectKey(userId: string, mediaType: string, ext: string): string {
  const datePrefix = new Date().toISOString().slice(0, 10);
  const safeExt = ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
  return `medvault/${mediaType}/${datePrefix}/${userId}/${uuidv4()}${safeExt}`;
}

function signLocalStorageToken(payload: Record<string, unknown>, expiresInSeconds: number): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: expiresInSeconds });
}

export function verifyLocalStorageToken(token: string): Record<string, any> {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as Record<string, any>;
}

/**
 * Resolves an objectKey inside UPLOADS_ROOT and prevents path traversal attacks.
 */
export function getLocalFilePath(objectKey: string): string {
  const normalized = objectKey.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(UPLOADS_ROOT, normalized);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep) && resolved !== UPLOADS_ROOT) {
    throw new Error('Invalid storage path: path traversal detected.');
  }
  return resolved;
}

export const storageService = {
  getDriver(): 'local' {
    return 'local';
  },

  async getSignedPutUrl(
    objectKey: string,
    contentType: string,
    expiresIn = env.SIGNED_URL_EXPIRY_SECONDS
  ): Promise<string> {
    const token = signLocalStorageToken({ op: 'put', objectKey, contentType }, expiresIn);
    return `${env.API_URL}/api/storage/local/upload/${token}`;
  },

  async initiateMultipartUpload(
    _objectKey: string,
    _contentType: string
  ): Promise<{ uploadId: string }> {
    const uploadId = uuidv4();
    const partsDir = getLocalFilePath(`__multipart/${uploadId}`);
    await fs.mkdir(partsDir, { recursive: true });
    return { uploadId };
  },

  async getSignedUploadPartUrl(
    objectKey: string,
    uploadId: string,
    partNumber: number,
    expiresIn = env.SIGNED_URL_EXPIRY_SECONDS
  ): Promise<string> {
    const token = signLocalStorageToken(
      { op: 'part', objectKey, uploadId, partNumber },
      expiresIn
    );
    return `${env.API_URL}/api/storage/local/part/${token}`;
  },

  async completeMultipartUpload(
    objectKey: string,
    uploadId: string,
    parts: Array<{ partNumber: number; etag: string }>
  ): Promise<void> {
    const sorted = [...parts].sort((a, b) => a.partNumber - b.partNumber);
    const destPath = getLocalFilePath(objectKey);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    const partsDir = getLocalFilePath(`__multipart/${uploadId}`);
    const buffers: Buffer[] = [];
    for (const part of sorted) {
      const partPath = path.join(partsDir, `part-${part.partNumber}`);
      const data = await fs.readFile(partPath);
      buffers.push(data);
    }
    await fs.writeFile(destPath, Buffer.concat(buffers));
    await fs.rm(partsDir, { recursive: true, force: true });
  },

  async abortMultipartUpload(_objectKey: string, uploadId: string): Promise<void> {
    const partsDir = getLocalFilePath(`__multipart/${uploadId}`);
    await fs.rm(partsDir, { recursive: true, force: true });
  },

  async headObject(objectKey: string): Promise<{ exists: boolean; sizeBytes: number }> {
    try {
      const stat = await fs.stat(getLocalFilePath(objectKey));
      return { exists: true, sizeBytes: stat.size };
    } catch {
      return { exists: false, sizeBytes: 0 };
    }
  },

  async getSignedDownloadUrl(
    objectKey: string,
    originalFileName: string,
    expiresIn = env.SIGNED_URL_EXPIRY_SECONDS
  ): Promise<string> {
    const safeName = path.basename(originalFileName).replace(/["\r\n]/g, '_');
    const token = signLocalStorageToken(
      { op: 'download', objectKey, fileName: safeName, disposition: 'attachment' },
      expiresIn
    );
    return `${env.API_URL}/api/storage/local/file/${token}`;
  },

  async getSignedPlaybackUrl(
    objectKey: string,
    mimeType: string,
    expiresIn = env.SIGNED_URL_EXPIRY_SECONDS
  ): Promise<string> {
    const token = signLocalStorageToken(
      { op: 'inline', objectKey, mimeType, disposition: 'inline' },
      expiresIn
    );
    return `${env.API_URL}/api/storage/local/file/${token}`;
  },

  async deleteObject(objectKey: string): Promise<void> {
    await fs.rm(getLocalFilePath(objectKey), { force: true });
  },

  async listObjectKeys(_prefix = 'medvault/'): Promise<Array<{ key: string; size: number }>> {
    const results: Array<{ key: string; size: number }> = [];
    async function walk(dir: string) {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.name === '__multipart') continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            await walk(full);
          } else {
            const stat = await fs.stat(full);
            const rel = path.relative(UPLOADS_ROOT, full).replace(/\\/g, '/');
            results.push({ key: rel, size: stat.size });
          }
        }
      } catch {
        // ignore if uploads dir doesn't exist yet
      }
    }
    await walk(UPLOADS_ROOT);
    return results;
  },
};
