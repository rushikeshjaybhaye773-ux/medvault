import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSend = vi.fn();

vi.mock('@aws-sdk/client-s3', () => {
  class S3Client {
    send = mockSend;
  }
  class PutObjectCommand {
    constructor(public input: any) {}
  }
  class GetObjectCommand {
    constructor(public input: any) {}
  }
  class DeleteObjectCommand {
    constructor(public input: any) {}
  }
  class HeadObjectCommand {
    constructor(public input: any) {}
  }
  class CreateMultipartUploadCommand {
    constructor(public input: any) {}
  }
  class UploadPartCommand {
    constructor(public input: any) {}
  }
  class CompleteMultipartUploadCommand {
    constructor(public input: any) {}
  }
  class AbortMultipartUploadCommand {
    constructor(public input: any) {}
  }
  class ListObjectsV2Command {
    constructor(public input: any) {}
  }
  return {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand,
    HeadObjectCommand,
    CreateMultipartUploadCommand,
    UploadPartCommand,
    CompleteMultipartUploadCommand,
    AbortMultipartUploadCommand,
    ListObjectsV2Command,
  };
});

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(async (_client: any, cmd: any) => {
    return `https://b2-signed.example/${cmd.input.Bucket}/${cmd.input.Key}`;
  }),
}));

describe('Backblaze B2 Storage Driver (Mocked S3Client)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    process.env.STORAGE_DRIVER = 'b2';
    process.env.B2_ENDPOINT = 'https://s3.us-west-004.backblazeb2.com';
    process.env.B2_REGION = 'us-west-004';
    process.env.B2_BUCKET = 'medvault-private';
    process.env.B2_KEY_ID = 'test-key-id';
    process.env.B2_APPLICATION_KEY = 'test-app-key';
  });

  it('uses B2 driver, generates signed PUT/GET URLs, and handles head/delete/multipart', async () => {
    vi.resetModules();
    const { storageService } = await import('../src/services/storageService.js');

    expect(storageService.getDriver()).toBe('b2');

    const putUrl = await storageService.getSignedPutUrl('medvault/pdf/1.pdf', 'application/pdf');
    expect(putUrl).toContain('medvault-private/medvault/pdf/1.pdf');

    const dlUrl = await storageService.getSignedDownloadUrl('medvault/pdf/1.pdf', 'notes.pdf');
    expect(dlUrl).toContain('medvault-private/medvault/pdf/1.pdf');

    mockSend.mockResolvedValueOnce({ ContentLength: 2048 });
    const head = await storageService.headObject('medvault/pdf/1.pdf');
    expect(head).toEqual({ exists: true, sizeBytes: 2048 });

    mockSend.mockResolvedValueOnce({ UploadId: 'b2-upload-123' });
    const mp = await storageService.initiateMultipartUpload('medvault/video/1.mp4', 'video/mp4');
    expect(mp.uploadId).toBe('b2-upload-123');

    mockSend.mockResolvedValueOnce({});
    await storageService.deleteObject('medvault/pdf/1.pdf');
    expect(mockSend).toHaveBeenCalled();
  });
});
