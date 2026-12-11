// Creates test users, their profiles and sample jobs for local development.
// Safe to run many times: users and profiles are upserted, each employer's jobs are only added once.
// Run: npm run db:seed
import { PrismaClient, type Prisma, type UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

const prisma = new PrismaClient();

export const TEST_PASSWORD = 'Password123!';

type SeedJob = Omit<Prisma.JobCreateManyInput, 'employerId'>;

interface SeedUser {
  email: string;
  fullName: string;
  role: UserRole;
  freelancerProfile?: Prisma.FreelancerProfileCreateWithoutUserInput;
  employerProfile?: Prisma.EmployerProfileCreateWithoutUserInput;
  jobs?: SeedJob[];
}

// Jobs have no image (the API only accepts images from your own Cloudinary account),
// so the app shows a coloured category placeholder for them.
const TEST_USERS: SeedUser[] = [
  {
    email: 'freelancer@freelancehub.test',
    fullName: 'Asha Patel',
    role: 'FREELANCER',
    freelancerProfile: {
      bio: 'Full-stack developer (React, Node.js, PostgreSQL) who loves clean, tested code.',
      skills: ['react', 'node', 'typescript', 'postgresql'],
      portfolioLinks: ['https://github.com/example'],
      location: 'Austin, TX',
    },
  },
  {
    // Complete profile but no Stripe: shows the "Connect Stripe before bidding" rule (Slice 4).
    // A seed can't connect Stripe: that needs Stripe's own onboarding pages.
    email: 'freelancer2@freelancehub.test',
    fullName: 'Leo Martins',
    role: 'FREELANCER',
    freelancerProfile: {
      bio: 'UI designer and front-end developer. I turn Figma designs into accessible React pages.',
      skills: ['figma', 'react', 'css', 'accessibility'],
      portfolioLinks: ['https://dribbble.com/example'],
      location: 'Chicago, IL',
    },
  },
  { email: 'admin@freelancehub.test', fullName: 'Admin User', role: 'ADMIN' },
  {
    email: 'employer@freelancehub.test',
    fullName: 'Ravi Kumar',
    role: 'EMPLOYER',
    employerProfile: {
      companyName: 'Kumar Digital',
      bio: 'A small studio building websites and apps for local businesses.',
      location: 'Denver, CO',
    },
    jobs: [
      {
        title: 'Build a React landing page for a SaaS product',
        description:
          'We need a fast, responsive landing page built with React and Tailwind CSS. Five sections, a pricing table and a contact form.',
        category: 'WEB_DEVELOPMENT',
        skills: ['react', 'tailwind', 'typescript'],
        budgetCents: 80_000,
      },
      {
        title: 'Design a logo and brand colours for a coffee shop',
        description:
          'Looking for a designer to create a simple, modern logo, a colour palette and two font choices for our new coffee shop.',
        category: 'DESIGN',
        skills: ['figma', 'branding'],
        budgetCents: 30_000,
      },
      {
        title: 'REST API with Node.js, Express and PostgreSQL',
        description:
          'Build a small REST API (users, orders, products) with Express and Prisma on PostgreSQL, with tests and clear documentation.',
        category: 'WEB_DEVELOPMENT',
        skills: ['node', 'express', 'postgresql'],
        budgetCents: 150_000,
      },
      {
        title: 'Set up GitHub Actions CI for a monorepo',
        description:
          'We want a CI pipeline that installs, type-checks, tests and builds our frontend and backend on every pull request.',
        category: 'DEVOPS',
        skills: ['github actions', 'ci/cd'],
        budgetCents: 25_000,
      },
      {
        title: 'Write five blog posts about remote work tools',
        description:
          'Five posts of about 1,200 words each, comparing popular remote work tools. Clear, friendly tone, with sources.',
        category: 'WRITING',
        skills: ['copywriting', 'seo'],
        budgetCents: 40_000,
        status: 'CANCELLED', // shows in the employer's Cancelled tab, hidden from Find work
      },
    ],
  },
  {
    email: 'employer2@freelancehub.test',
    fullName: 'Maria Lopez',
    role: 'EMPLOYER',
    employerProfile: {
      companyName: 'GreenLeaf Health',
      bio: 'A health-tech startup making booking and reminder apps for small clinics.',
      location: 'Miami, FL',
    },
    jobs: [
      {
        title: 'React Native app for booking clinic appointments',
        description:
          'An iOS and Android app where patients pick a clinic, a doctor and a time slot. Our REST API is ready; we need the app.',
        category: 'MOBILE_DEVELOPMENT',
        skills: ['react native', 'typescript', 'expo'],
        budgetCents: 450_000,
      },
      {
        title: 'Dashboard of appointment trends with charts',
        description:
          'Build an internal dashboard that shows weekly bookings, no-shows and busiest hours from our PostgreSQL data, with clear charts.',
        category: 'DATA_AI',
        skills: ['python', 'sql', 'data visualization'],
        budgetCents: 120_000,
      },
      {
        title: 'Fix accessibility issues on our patient website',
        description:
          'Audit our website for WCAG 2.1 AA problems (contrast, labels, keyboard use) and fix them in our React code base.',
        category: 'WEB_DEVELOPMENT',
        skills: ['react', 'accessibility', 'css'],
        budgetCents: 60_000,
      },
      {
        title: 'Friendly onboarding screens for a health app',
        description:
          'Design four onboarding screens in Figma for our booking app: welcome, permissions, profile set-up and a first booking.',
        category: 'DESIGN',
        skills: ['figma', 'ui design', 'mobile'],
        budgetCents: 35_000,
      },
      {
        title: 'Write help-centre articles for clinic staff',
        description:
          'Ten short help articles that explain how clinic staff manage bookings, cancellations and reminders in our admin panel.',
        category: 'WRITING',
        skills: ['technical writing'],
        budgetCents: 25_000,
      },
      {
        title: 'Docker set-up for our Node.js API',
        description:
          'Write a Dockerfile and a docker-compose file (API + PostgreSQL) so every developer can run our backend with one command.',
        category: 'DEVOPS',
        skills: ['docker', 'node', 'postgresql'],
        budgetCents: 30_000,
      },
    ],
  },
  {
    email: 'employer3@freelancehub.test',
    fullName: 'James Carter',
    role: 'EMPLOYER',
    employerProfile: {
      companyName: null, // shows the person's own name on job cards
      bio: 'Solo founder building an online store for handmade furniture.',
      location: 'Portland, OR',
    },
    jobs: [
      {
        title: 'Shopify-style online store with Next.js',
        description:
          'A small online store: product pages, a cart and Stripe checkout. Clean design, fast pages and easy for me to update.',
        category: 'WEB_DEVELOPMENT',
        skills: ['next.js', 'react', 'stripe'],
        budgetCents: 300_000,
      },
      {
        title: 'Product photos clean-up and background removal',
        description:
          'Edit 40 product photos of furniture: remove backgrounds, fix the colours and export them in two sizes for the web.',
        category: 'DESIGN',
        skills: ['photoshop', 'photo editing'],
        budgetCents: 20_000,
      },
      {
        title: 'Recommend similar products with simple machine learning',
        description:
          'Suggest "you may also like" products based on category, price and what other buyers viewed. Explain the approach simply.',
        category: 'DATA_AI',
        skills: ['python', 'machine learning'],
        budgetCents: 90_000,
      },
      {
        title: 'SEO product descriptions for 30 furniture items',
        description:
          'Write unique product descriptions of about 150 words for 30 handmade furniture items, with good keywords for search.',
        category: 'WRITING',
        skills: ['copywriting', 'seo'],
        budgetCents: 15_000,
      },
      {
        title: 'Simple inventory app for my workshop',
        description:
          'A small mobile app to track wood, parts and finished pieces in my workshop, with low-stock reminders. Android is enough.',
        category: 'MOBILE_DEVELOPMENT',
        skills: ['flutter', 'firebase'],
        budgetCents: 110_000,
      },
      {
        title: 'Help me choose and set up analytics for my store',
        description:
          'I need advice and set-up for privacy-friendly analytics, so I can see which products people view and where they leave.',
        category: 'OTHER',
        skills: ['analytics'],
        budgetCents: 10_000,
      },
    ],
  },
];

async function main() {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 12);

  for (const { email, fullName, role, freelancerProfile, employerProfile, jobs } of TEST_USERS) {
    const user = await prisma.user.upsert({
      where: { email },
      update: { fullName, role, passwordHash, status: 'ACTIVE' },
      create: { email, fullName, role, passwordHash },
    });

    // Signup creates an empty profile; the seed fills it in (or creates it if missing).
    if (freelancerProfile) {
      await prisma.freelancerProfile.upsert({
        where: { userId: user.id },
        update: freelancerProfile,
        create: { ...freelancerProfile, userId: user.id },
      });
    }
    if (employerProfile) {
      await prisma.employerProfile.upsert({
        where: { userId: user.id },
        update: employerProfile,
        create: { ...employerProfile, userId: user.id },
      });
    }

    let jobsNote = '';
    if (jobs) {
      const existing = await prisma.job.count({ where: { employerId: user.id } });
      if (existing === 0) {
        await prisma.job.createMany({ data: jobs.map((job) => ({ ...job, employerId: user.id })) });
        jobsNote = ` + ${jobs.length} jobs`;
      } else {
        jobsNote = ' (jobs already exist, skipped)';
      }
    }
    console.log(`✔ ${role.padEnd(10)} ${email}${jobsNote}`);
  }

  console.log(`\nAll test users have the password: ${TEST_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
