import fs from 'fs/promises';
import path from 'path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { Subject } from '../src/models/Subject.js';
import { defaultDenyPermissions, fullPermissions, User } from '../src/models/User.js';
import { ensureSeedDefaults } from '../src/services/seedService.js';
import { hashPassword } from '../src/utils/crypto.js';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;

describe('MedVault Local Storage, Auth, RBAC, Upload, Download & Delete Flow', () => {
  let adminCookie: string[] = [];
  let studentCookie: string[] = [];
  let subjectId = '';

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await ensureSeedDefaults();
    app = createApp();

    const adminHash = await hashPassword('AdminPass123');
    await User.create({
      username: 'testadmin',
      email: 'testadmin@medvault.local',
      fullName: 'Test Admin',
      passwordHash: adminHash,
      role: 'super_admin',
      status: 'active',
      permissions: { ...fullPermissions },
      mustChangePassword: false,
    });

    const studentHash = await hashPassword('StudentPass123');
    await User.create({
      username: 'teststudent',
      email: 'teststudent@medvault.local',
      fullName: 'Test Student',
      passwordHash: studentHash,
      role: 'student',
      status: 'active',
      permissions: { ...defaultDenyPermissions }, // deny-by-default
      mustChangePassword: false,
    });

    const subject = await Subject.findOne();
    subjectId = subject!._id.toString();
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  it('rejects unauthenticated requests and invalid credentials', async () => {
    const unauth = await request(app).get('/api/content');
    expect(unauth.status).toBe(401);

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'testadmin', password: 'WrongPassword' });
    expect(badLogin.status).toBe(401);
  });

  it('logs in admin and student with HTTP-only cookies', async () => {
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'testadmin', password: 'AdminPass123' });
    expect(adminRes.status).toBe(200);
    adminCookie = adminRes.headers['set-cookie'] as unknown as string[];
    expect(adminCookie).toBeDefined();

    const studentRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'teststudent', password: 'StudentPass123' });
    expect(studentRes.status).toBe(200);
    studentCookie = studentRes.headers['set-cookie'] as unknown as string[];
    expect(studentCookie).toBeDefined();
  });

  it('uploads a file to local uploads/, blocks unauthorized student, allows authorized download, and deletes from disk', async () => {
    const fileContent = Buffer.from('%PDF-1.4 Test Medical Note Content');

    // 1. Initiate upload as admin
    const initRes = await request(app)
      .post('/api/content/uploads/initiate')
      .set('Cookie', adminCookie)
      .send({
        fileName: 'cardio-notes.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: fileContent.length,
        mediaType: 'pdf',
        subjectId,
        isMultipart: false,
      });
    expect(initRes.status).toBe(201);
    const { uploadSessionId, uploadUrl, objectKey } = initRes.body;
    expect(uploadUrl).toContain('/api/storage/local/upload/');

    // 2. Upload file bytes to local storage endpoint
    const uploadPath = new URL(uploadUrl).pathname;
    const putRes = await request(app)
      .put(uploadPath)
      .set('Content-Type', 'application/pdf')
      .send(fileContent);
    expect(putRes.status).toBe(200);

    // 3. Complete upload (private visibility)
    const completeRes = await request(app)
      .post('/api/content/uploads/complete')
      .set('Cookie', adminCookie)
      .send({
        uploadSessionId,
        title: 'Private Cardio Notes',
        description: 'Confidential MD notes',
        subjectId,
        visibility: 'private',
      });
    expect(completeRes.status).toBe(201);
    const contentId = completeRes.body.content._id;

    // Confirm file exists on disk inside UPLOADS_DIR
    const diskPath = path.resolve(env.UPLOADS_DIR, objectKey);
    const stat = await fs.stat(diskPath);
    expect(stat.size).toBe(fileContent.length);

    // 4. Unauthorized student cannot view or download private file
    const studentView = await request(app)
      .get(`/api/content/${contentId}`)
      .set('Cookie', studentCookie);
    expect(studentView.status).toBe(403);

    const studentDl = await request(app)
      .get(`/api/content/${contentId}/download-url`)
      .set('Cookie', studentCookie);
    expect(studentDl.status).toBe(403);

    // 5. Authorized admin can download exact file bytes
    const adminDl = await request(app)
      .get(`/api/content/${contentId}/download-url`)
      .set('Cookie', adminCookie);
    expect(adminDl.status).toBe(200);
    const dlPath = new URL(adminDl.body.url).pathname;
    const fileRes = await request(app).get(dlPath);
    expect(fileRes.status).toBe(200);
    expect(fileRes.text).toBe(fileContent.toString());

    // 6. Unauthorized student cannot delete admin's file
    const studentDel = await request(app)
      .delete(`/api/content/${contentId}`)
      .set('Cookie', studentCookie);
    expect(studentDel.status).toBe(403);

    // 7. Admin deletes file -> removed from disk
    const adminDel = await request(app)
      .delete(`/api/content/${contentId}`)
      .set('Cookie', adminCookie);
    expect(adminDel.status).toBe(200);

    await expect(fs.stat(diskPath)).rejects.toThrow();
  });
});
