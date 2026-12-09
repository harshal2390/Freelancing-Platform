// Creates test users for local development. Safe to run many times (upsert).
// Run: npm run db:seed
import { PrismaClient, type UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

const prisma = new PrismaClient();

export const TEST_PASSWORD = 'Password123!';

const TEST_USERS: { email: string; fullName: string; role: UserRole }[] = [
  { email: 'employer@freelancehub.test', fullName: 'Ravi Kumar', role: 'EMPLOYER' },
  { email: 'freelancer@freelancehub.test', fullName: 'Asha Patel', role: 'FREELANCER' },
  { email: 'admin@freelancehub.test', fullName: 'Admin User', role: 'ADMIN' },
];

async function main() {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 12);

  for (const user of TEST_USERS) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { fullName: user.fullName, role: user.role, passwordHash, status: 'ACTIVE' },
      create: { ...user, passwordHash },
    });
    console.log(`✔ ${user.role.padEnd(10)} ${user.email}`);
  }
  console.log(`\nAll test users have the password: ${TEST_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
