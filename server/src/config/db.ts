import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB(uri?: string): Promise<typeof mongoose> {
  const targetUri = uri || env.MONGODB_URI;
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(targetUri, {
    autoIndex: true,
  });
  return conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
