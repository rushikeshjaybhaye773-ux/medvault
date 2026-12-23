import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { ensureSeedDefaults } from './services/seedService.js';

async function start() {
  try {
    await connectDB();
    await ensureSeedDefaults();
    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`MedVault API running on port ${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (err) {
    console.error('Failed to start MedVault server:', err);
    process.exit(1);
  }
}

start();
