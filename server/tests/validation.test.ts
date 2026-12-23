import { describe, expect, it } from 'vitest';
import { validateUploadFile } from '../src/utils/fileValidation.js';
import { generateTemporaryPassword, hashPassword, verifyPassword } from '../src/utils/crypto.js';

describe('Security & Validation Utilities', () => {
  it('blocks dangerous executable and active content extensions', () => {
    const blocked = ['malware.exe', 'script.sh', 'xss.html', 'vector.svg', 'shell.php'];
    for (const file of blocked) {
      const res = validateUploadFile(file, 'application/octet-stream', 'document', 1024, 1024 * 1024);
      expect(res.valid).toBe(false);
    }
  });

  it('allows valid MP4 video and marks compatible playback', () => {
    const res = validateUploadFile('lecture.mp4', 'video/mp4', 'video', 50 * 1024 * 1024, 2 * 1024 * 1024 * 1024);
    expect(res.valid).toBe(true);
    expect(res.isCompatiblePlayback).toBe(true);
  });

  it('allows MKV video with compatibility warning note', () => {
    const res = validateUploadFile('lecture.mkv', 'video/x-matroska', 'video', 50 * 1024 * 1024, 2 * 1024 * 1024 * 1024);
    expect(res.valid).toBe(true);
    expect(res.isCompatiblePlayback).toBe(false);
    expect(res.conversionNote).toContain('MP4');
  });

  it('rejects files exceeding individual file size limit', () => {
    const res = validateUploadFile('big.pdf', 'application/pdf', 'pdf', 2000, 1000);
    expect(res.valid).toBe(false);
  });

  it('hashes and verifies passwords with bcrypt', async () => {
    const pwd = generateTemporaryPassword(14);
    const hash = await hashPassword(pwd);
    expect(hash).not.toBe(pwd);
    expect(await verifyPassword(pwd, hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
  });
});
