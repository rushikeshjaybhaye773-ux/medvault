import express, { Request, Response, Router } from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { getLocalFilePath, verifyLocalStorageToken } from '../services/storageService.js';

const router = Router();

// Single-file PUT upload (local dev fallback)
router.put(
  '/upload/:token',
  express.raw({ type: '*/*', limit: '2gb' }),
  async (req: Request, res: Response) => {
    try {
      const payload = verifyLocalStorageToken(String(req.params.token));
      if (payload.op !== 'put' || !payload.objectKey) {
        res.status(403).json({ error: 'Invalid upload token.' });
        return;
      }
      const dest = getLocalFilePath(payload.objectKey);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
      await fsp.writeFile(dest, body);
      const etag = crypto.createHash('md5').update(body).digest('hex');
      res.setHeader('ETag', `"${etag}"`);
      res.status(200).json({ ok: true, etag });
    } catch {
      res.status(403).json({ error: 'Upload token expired or invalid.' });
    }
  }
);

// Multipart part PUT upload (local dev fallback)
router.put(
  '/part/:token',
  express.raw({ type: '*/*', limit: '200mb' }),
  async (req: Request, res: Response) => {
    try {
      const payload = verifyLocalStorageToken(String(req.params.token));
      if (payload.op !== 'part' || !payload.uploadId || !payload.partNumber) {
        res.status(403).json({ error: 'Invalid part token.' });
        return;
      }
      const partsDir = getLocalFilePath(`__multipart/${payload.uploadId}`);
      await fsp.mkdir(partsDir, { recursive: true });
      const partPath = path.join(partsDir, `part-${payload.partNumber}`);
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
      await fsp.writeFile(partPath, body);
      const etag = crypto.createHash('md5').update(body).digest('hex');
      res.setHeader('ETag', `"${etag}"`);
      res.status(200).json({ ok: true, etag: `"${etag}"` });
    } catch {
      res.status(403).json({ error: 'Part token expired or invalid.' });
    }
  }
);

// Signed download / inline playback with HTTP Range support (local dev fallback)
router.get('/file/:token', async (req: Request, res: Response) => {
  try {
    const payload = verifyLocalStorageToken(String(req.params.token));
    if (!payload.objectKey) {
      res.status(403).json({ error: 'Invalid file token.' });
      return;
    }

    const filePath = getLocalFilePath(payload.objectKey);
    const stat = await fsp.stat(filePath).catch(() => null);
    if (!stat) {
      res.status(404).json({ error: 'File not found in local storage.' });
      return;
    }

    if (payload.disposition === 'attachment' && payload.fileName) {
      res.setHeader('Content-Disposition', `attachment; filename="${payload.fileName}"`);
    } else {
      res.setHeader('Content-Disposition', 'inline');
    }

    if (payload.mimeType) {
      res.setHeader('Content-Type', payload.mimeType);
    }

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': payload.mimeType || 'application/octet-stream',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', stat.size);
    res.setHeader('Accept-Ranges', 'bytes');
    fs.createReadStream(filePath).pipe(res);
  } catch {
    res.status(403).json({ error: 'File token expired or invalid.' });
  }
});

export default router;
