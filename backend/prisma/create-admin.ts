// Creates the first admin on a real database (the live site), where the seed must never run:
// the seed's password is public (D-011). It can also set a new password for an existing admin.
//
// Run it from your own computer. The values live only in that terminal, never in git:
//   PowerShell:
//     $env:DATABASE_URL = "<the database's connection string>"
//     $env:ADMIN_EMAIL = "you@example.com"; $env:ADMIN_NAME = "Your Name"
//     $env:ADMIN_PASSWORD = "<a long password>"
//     npm run db:create-admin
// Without DATABASE_URL in the terminal it uses backend/.env (your local database).
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import 'dotenv/config'; // never overwrites a value already set in the terminal

const MIN_PASSWORD_LENGTH = 12; // stricter than signup (8): this account can move money
const BCRYPT_MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything longer (like signup)

function readSetting(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Set ${name} in this terminal first (see the top of this file).`);
  return value;
}

async function main(): Promise<void> {
  const email = readSetting('ADMIN_EMAIL').toLowerCase();
  const fullName = readSetting('ADMIN_NAME');
  const password = readSetting('ADMIN_PASSWORD');

  if (!email.includes('@')) throw new Error('ADMIN_EMAIL must be an email address.');
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_PASSWORD_BYTES) {
    throw new Error(`ADMIN_PASSWORD must be at most ${BCRYPT_MAX_PASSWORD_BYTES} bytes.`);
  }
  if (password === 'Password123!') throw new Error('That is the public seed password.');

  // Say which database this is, so nobody writes to the wrong one by mistake.
  const databaseHost = new URL(readSetting('DATABASE_URL')).host;
  console.log(`Database: ${databaseHost}`);

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    // Never turn a freelancer or employer into an admin: their contracts would make no sense.
    if (existing && existing.role !== 'ADMIN') {
      throw new Error(`${email} already belongs to a ${existing.role.toLowerCase()} account.`);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.upsert({
      where: { email },
      update: { fullName, passwordHash, status: 'ACTIVE' },
      create: { email, fullName, role: 'ADMIN', passwordHash },
    });
    console.log(existing ? `Admin ${email}: new password saved.` : `Admin ${email} created.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
