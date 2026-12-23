import readline from 'readline';
import { connectDB, disconnectDB } from '../config/db.js';
import { fullPermissions, User } from '../models/User.js';
import { ensureSeedDefaults } from '../services/seedService.js';
import { hashPassword } from '../utils/crypto.js';

function ask(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    let password = '';
    const onData = (char: Buffer) => {
      const str = char.toString('utf8');
      if (str === '\r' || str === '\n' || str === '\u0004') {
        if (stdin.isTTY) stdin.setRawMode(Boolean(wasRaw));
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(password);
      } else if (str === '\u0003') {
        process.exit(1);
      } else if (str === '\u007f' || str === '\b') {
        password = password.slice(0, -1);
      } else {
        password += str;
      }
    };
    stdin.on('data', onData);
  });
}

async function run() {
  await connectDB();
  await ensureSeedDefaults();

  const existingSuperAdmin = await User.findOne({ role: 'super_admin' });
  if (existingSuperAdmin) {
    console.error('A Super Admin account already exists. Aborting to prevent duplicates.');
    await disconnectDB();
    process.exit(1);
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const username = await ask(rl, 'Super Admin Username: ');
    const email = await ask(rl, 'Super Admin Email: ');
    const fullName = (await ask(rl, 'Full Name (e.g., Dr. Platform Owner): ')) || 'Platform Owner';
    rl.close();

    const password = await askHidden('Super Admin Password (min 8 chars): ');
    if (password.length < 8) {
      console.error('Password must be at least 8 characters long.');
      process.exit(1);
    }

    const passwordHash = await hashPassword(password);
    await User.create({
      username: username.toLowerCase(),
      email: email.toLowerCase(),
      fullName,
      passwordHash,
      role: 'super_admin',
      status: 'active',
      permissions: { ...fullPermissions },
      storageQuotaBytes: 10737418240,
      mustChangePassword: false,
    });

    console.log('Initial Super Admin created successfully.');
  } finally {
    await disconnectDB();
  }
}

run().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
