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

const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), 'local-storage');

let r2Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (!r2Client) {
    const endpoint =
      env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
    r2Client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return r2Client;
}

export function isR2Configured(): boolean {
  return (
    env.STORAGE_DRIVER === 'r2' &&
    Boolean(env.R2_ACCESS_KEY_ID) &&
    Boolean(env.R2_SECRET_ACCESS_KEY) &&
    Boolean(env.R2_BUCKET_NAME) &&
    Boolean(env.R2_ENDPOINT || env.R2_ACCOUNT_ID)
  );
}

export function generateObjectKey(userId: string, mediaType: string, ext: string): string {
  const datePrefix = new Date().toISOString().slice(0, 10);
  return `medvault/${mediaType}/${datePrefix}/${userId}/${uuidv4()}${ext}`;
}

function signLocalStorageToken(payload: Record<string, unknown>, expiresInSeconds: number): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: expiresInSeconds });
}

export function verifyLocalStorageToken(token: string): Record<string, any> {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as Record<string, any>;
}

export function getLocalFilePath(objectKey: string): string {
  const safeKey = objectKey.replace(/\.\./g, '').replace(/^\/+/, '');
  return path.join(LOCAL_STORAGE_ROOT, safeKey);
}

export const storageService = {
  getDriver(): 'r2' | 'local' {
    return isR2Configured() ? 'r2' : 'local';
  },

  async getSignedPutUrl(
    objectKey: string,
    contentType: string,
    expiresIn = env.SIGNED_URL_EXPIRY_SECONDS
  ): Promise<string> {
    if (isR2Configured()) {
      const cmd = new PutObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        ContentType: contentType,
      });
      return getSignedUrl(getR2Client(), cmd, { expiresIn });
    }
    const token = signLocalStorageToken({ op: 'put', objectKey, contentType }, expiresIn);
    return `${env.API_URL}/api/storage/local/upload/${token}`;
  },

  async initiateMultipartUpload(
    objectKey: string,
    contentType: string
  ): Promise<{ uploadId: string }> {
    if (isR2Configured()) {
      const cmd = new CreateMultipartUploadCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        ContentType: contentType,
      });
      const res = await getR2Client().send(cmd);
      if (!res.UploadId) throw new Error('Failed to initiate R2 multipart upload');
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
    if (isR2Configured()) {
      const cmd = new UploadPartCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        UploadId: uploadId,
        PartNumber: partNumber,
      });
      return getSignedUrl(getR2Client(), cmd, { expiresIn });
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
    if (isR2Configured()) {
      const cmd = new CompleteMultipartUploadCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: sorted.map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
        },
      });
      await getR2Client().send(cmd);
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
    if (isR2Configured()) {
      const cmd = new AbortMultipartUploadCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        UploadId: uploadId,
      });
      await getR2Client().send(cmd);
      return;
    }
    const partsDir = getLocalFilePath(`__multipart/${uploadId}`);
    await fs.rm(partsDir, { recursive: true, force: true });
  },

  async headObject(objectKey: string): Promise<{ exists: boolean; sizeBytes: number }> {
    if (isR2Configured()) {
      try {
        const res = await getR2Client().send(
          new HeadObjectCommand({
            Bucket: env.R2_BUCKET_NAME,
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
    const safeName = originalFileName.replace(/["\r\n]/g, '_');
    if (isR2Configured()) {
      const cmd = new GetObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        ResponseContentDisposition: `attachment; filename="${safeName}"`,
      });
      return getSignedUrl(getR2Client(), cmd, { expiresIn });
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
    if (isR2Configured()) {
      const cmd = new GetObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        ResponseContentType: mimeType,
        ResponseContentDisposition: 'inline',
      });
      return getSignedUrl(getR2Client(), cmd, { expiresIn });
    }
    const token = signLocalStorageToken(
      { op: 'inline', objectKey, mimeType, disposition: 'inline' },
      expiresIn
    );
    return `${env.API_URL}/api/storage/local/file/${token}`;
  },

  async deleteObject(objectKey: string): Promise<void> {
    if (isR2Configured()) {
      await getR2Client().send(
        new DeleteObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: objectKey,
        })
      );
      return;
    }
    await fs.rm(getLocalFilePath(objectKey), { force: true });
  },

  async listObjectKeys(prefix = 'medvault/'): Promise<Array<{ key: string; size: number }>> {
    if (isR2Configured()) {
      const res = await getR2Client().send(
        new ListObjectsV2Command({
          Bucket: env.R2_BUCKET_NAME,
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
            const rel = path.relative(LOCAL_STORAGE_ROOT, full).replace(/\\/g, '/');
            results.push({ key: rel, size: stat.size });
          }
        }
      } catch {
        // ignore if dir doesn't exist yet
      }
    }
    await walk(LOCAL_STORAGE_ROOT);
    return results;
  },
};
