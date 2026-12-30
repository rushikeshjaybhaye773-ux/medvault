import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs/promises';
import path from 'path';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';

const UPLOADS_ROOT = path.resolve(env.UPLOADS_DIR);

let b2Client: S3Client | null = null;

export function isB2Configured(): boolean {
  return (
    env.STORAGE_DRIVER === 'b2' &&
    Boolean(env.B2_ENDPOINT) &&
    Boolean(env.B2_REGION) &&
    Boolean(env.B2_BUCKET) &&
    Boolean(env.B2_KEY_ID) &&
    Boolean(env.B2_APPLICATION_KEY)
  );
}

function getB2Client(): S3Client {
  if (!b2Client) {
    if (!isB2Configured()) {
      throw new Error(
        'Backblaze B2 is selected (STORAGE_DRIVER=b2) but B2_ENDPOINT, B2_REGION, B2_BUCKET, B2_KEY_ID, or B2_APPLICATION_KEY is missing.'
      );
    }
    b2Client = new S3Client({
      endpoint: env.B2_ENDPOINT,
      region: env.B2_REGION,
      credentials: {
        accessKeyId: env.B2_KEY_ID,
        secretAccessKey: env.B2_APPLICATION_KEY,
      },
      forcePathStyle: true,
    });
  }
  return b2Client;
}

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
  getDriver(): 'local' | 'b2' {
    return isB2Configured() ? 'b2' : 'local';
  },

  async getSignedPutUrl(
    objectKey: string,
    contentType: string,
    expiresIn = env.SIGNED_URL_EXPIRY_SECONDS
  ): Promise<string> {
    if (isB2Configured()) {
      const cmd = new PutObjectCommand({
        Bucket: env.B2_BUCKET,
        Key: objectKey,
        ContentType: contentType,
      });
      return getSignedUrl(getB2Client(), cmd, { expiresIn });
    }
    const token = signLocalStorageToken({ op: 'put', objectKey, contentType }, expiresIn);
    return `${env.API_URL}/api/storage/local/upload/${token}`;
  },

  async initiateMultipartUpload(
    objectKey: string,
    contentType: string
  ): Promise<{ uploadId: string }> {
    if (isB2Configured()) {
      const cmd = new CreateMultipartUploadCommand({
        Bucket: env.B2_BUCKET,
        Key: objectKey,
        ContentType: contentType,
      });
      const res = await getB2Client().send(cmd);
      if (!res.UploadId) throw new Error('Failed to initiate Backblaze B2 multipart upload.');
      return { uploadId: res.UploadId };
    }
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
    if (isB2Configured()) {
      const cmd = new UploadPartCommand({
        Bucket: env.B2_BUCKET,
        Key: objectKey,
        UploadId: uploadId,
        PartNumber: partNumber,
      });
      return getSignedUrl(getB2Client(), cmd, { expiresIn });
    }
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
    if (isB2Configured()) {
      const cmd = new CompleteMultipartUploadCommand({
        Bucket: env.B2_BUCKET,
        Key: objectKey,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: sorted.map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
        },
      });
      await getB2Client().send(cmd);
      return;
    }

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

  async abortMultipartUpload(objectKey: string, uploadId: string): Promise<void> {
    if (isB2Configured()) {
      const cmd = new AbortMultipartUploadCommand({
        Bucket: env.B2_BUCKET,
        Key: objectKey,
        UploadId: uploadId,
      });
      await getB2Client().send(cmd);
      return;
    }
    const partsDir = getLocalFilePath(`__multipart/${uploadId}`);
    await fs.rm(partsDir, { recursive: true, force: true });
  },

  async headObject(objectKey: string): Promise<{ exists: boolean; sizeBytes: number }> {
    if (isB2Configured()) {
      try {
        const res = await getB2Client().send(
          new HeadObjectCommand({
            Bucket: env.B2_BUCKET,
            Key: objectKey,
          })
        );
        return { exists: true, sizeBytes: res.ContentLength || 0 };
      } catch {
        return { exists: false, sizeBytes: 0 };
      }
    }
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
    if (isB2Configured()) {
      const cmd = new GetObjectCommand({
        Bucket: env.B2_BUCKET,
        Key: objectKey,
        ResponseContentDisposition: `attachment; filename="${safeName}"`,
      });
      return getSignedUrl(getB2Client(), cmd, { expiresIn });
    }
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
    if (isB2Configured()) {
      const cmd = new GetObjectCommand({
        Bucket: env.B2_BUCKET,
        Key: objectKey,
        ResponseContentType: mimeType,
        ResponseContentDisposition: 'inline',
      });
      return getSignedUrl(getB2Client(), cmd, { expiresIn });
    }
    const token = signLocalStorageToken(
      { op: 'inline', objectKey, mimeType, disposition: 'inline' },
      expiresIn
    );
    return `${env.API_URL}/api/storage/local/file/${token}`;
  },

  async deleteObject(objectKey: string): Promise<void> {
    if (isB2Configured()) {
      await getB2Client().send(
        new DeleteObjectCommand({
          Bucket: env.B2_BUCKET,
          Key: objectKey,
        })
      );
      return;
    }
    await fs.rm(getLocalFilePath(objectKey), { force: true });
  },

  async listObjectKeys(prefix = 'medvault/'): Promise<Array<{ key: string; size: number }>> {
    if (isB2Configured()) {
      const res = await getB2Client().send(
        new ListObjectsV2Command({
          Bucket: env.B2_BUCKET,
          Prefix: prefix,
        })
      );
      return (res.Contents || []).map((c) => ({
        key: c.Key || '',
        size: c.Size || 0,
      }));
    }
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
