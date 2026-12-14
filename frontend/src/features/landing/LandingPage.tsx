import {
  ArrowRightIcon,
  BadgeCheckIcon,
  BanknoteIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CodeIcon,
  GavelIcon,
  LockIcon,
  MessageSquareIcon,
  ReceiptIcon,
  RotateCcwIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAppSelector } from '@/app/store';
import { Logo, ThemeToggle } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { selectIsLoggedIn } from '@/features/auth/authSlice';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------- content

const CURRENT_YEAR = new Date().getFullYear();

const NAV_LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#escrow', label: 'Escrow' },
  { href: '#features', label: 'Features' },
  { href: '#fees', label: 'Fees' },
  { href: '#faq', label: 'FAQ' },
];

const GUARANTEES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: LockIcon,
    title: 'Funded up front',
    text: 'No work starts until the full amount is in escrow.',
  },
  {
    icon: BadgeCheckIcon,
    title: 'Released on approval',
    text: 'One click from the client pays the freelancer.',
  },
  {
    icon: ClockIcon,
    title: '7-day auto-release',
    text: 'A silent client can’t hold your money hostage.',
  },
  {
    icon: ScaleIcon,
    title: 'Fair disputes',
    text: 'Can’t agree? A neutral admin reads both sides and decides.',
  },
];

const HOW_IT_WORKS = {
  employers: [
    {
      title: 'Post a job',
      text: 'Describe the project, your budget and the deadline. It takes two minutes.',
    },
    {
      title: 'Compare bids and hire',
      text: 'Freelancers send a price, a timeline and a pitch. Pick the best fit.',
    },
    {
      title: 'Fund the escrow',
      text: 'Pay the agreed amount by card. We hold it safely; the freelancer can start.',
    },
    {
      title: 'Approve and release',
      text: 'Happy with the delivery? Approve it and the money goes to the freelancer.',
    },
  ],
  freelancers: [
    {
      title: 'Create a profile',
      text: 'Show your skills and portfolio, and connect Stripe so you can be paid.',
    },
    {
      title: 'Bid on projects',
      text: 'Browse open IT projects and send a proposal with your price.',
    },
    {
      title: 'Start once it’s funded',
      text: 'You only begin when the full payment is already locked in escrow.',
    },
    {
      title: 'Deliver and get paid',
      text: 'Mark the work delivered. Payment is released on approval or after 7 days.',
    },
  ],
};

const LIFECYCLE = [
  { title: 'Hired', text: 'The client accepts a bid. Price and fees are fixed in a contract.' },
  { title: 'Funded', text: 'The client pays. The money is locked; neither side can touch it.' },
  { title: 'In progress', text: 'The freelancer works. Both sides chat inside the contract.' },
  { title: 'Delivered', text: 'The freelancer submits the work. A 7-day review window starts.' },
  {
    title: 'Released',
    text: 'The client approves (or the window ends) and the freelancer is paid.',
  },
];

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: ShieldCheckIcon,
    title: 'Escrow on every contract',
    text: 'Payment is secured before work begins and only moves when the rules allow it.',
  },
  {
    icon: MessageSquareIcon,
    title: 'Real-time chat per contract',
    text: 'Every conversation lives next to the contract it belongs to. Nothing gets lost.',
  },
  {
    icon: ReceiptIcon,
    title: 'Fees shown up front',
    text: 'Both sides see the exact breakdown before they commit. No surprises at payout.',
  },
  {
    icon: GavelIcon,
    title: 'Two-sided disputes',
    text: 'Either side can open one. An admin reads the chat, then releases the money or refunds it.',
  },
  {
    icon: BanknoteIcon,
    title: 'Payouts with Stripe',
    text: 'Freelancers are paid straight to their bank through Stripe Connect.',
  },
  {
    icon: CodeIcon,
    title: 'Built for tech projects',
    text: 'Web and mobile development, design, data and more, focused on IT work.',
  },
];

const FAQS = [
  {
    q: 'What does “escrow” mean here?',
    a: 'When a freelancer is hired, the client pays the full project price up front. FreelanceHub holds that money and only releases it to the freelancer when the work is approved, or refunds it to the client if the project is cancelled.',
  },
  {
    q: 'When does the freelancer get paid?',
    a: 'As soon as the client approves the delivery. If the client doesn’t respond within 7 days of delivery, the payment is released automatically.',
  },
  {
    q: 'What if we disagree about the work?',
    a: 'Either side can open a dispute before the work is approved, which stops the auto-release. The money stays in escrow while an admin reviews the contract and the chat, then releases it to the freelancer or refunds the client in full.',
  },
  {
    q: 'Can a project be cancelled?',
    a: 'Yes. Before the escrow is funded, either side can cancel and no money moves. After that, the freelancer can cancel and the client gets a full refund; a client who wants out opens a dispute instead.',
  },
  {
    q: 'How much does it cost?',
    a: 'Joining is free, and employers pay only the project price. Freelancers pay a 10% fee, taken from the price when the payment is released. Both sides see the exact amounts before anyone commits.',
  },
  {
    q: 'Is real money involved?',
    a: 'No. FreelanceHub is a portfolio project. Payments run in Stripe test mode, so you can try the whole flow with test cards and no real money moves.',
  },
];

// ---------------------------------------------------------------- sections

function Header() {
  const isLoggedIn = useAppSelector(selectIsLoggedIn);

  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-background/70 backdrop-blur-lg supports-[backdrop-filter]:border-border/50">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 md:px-6">
        <Logo />
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="transition-colors hover:text-foreground">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {isLoggedIn ? (
            <Button asChild>
              <Link to="/dashboard">Go to dashboard</Link>
            </Button>
          ) : (
            <>
              <Button variant="ghost" asChild className="hidden sm:inline-flex">
                <Link to="/login">Log in</Link>
              </Button>
              <Button asChild>
                <Link to="/signup">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/** A realistic, non-interactive preview of a funded contract: the product in one picture. */
function ProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-primary/20 blur-3xl" />

      <div className="rounded-2xl border bg-card p-5 shadow-2xl shadow-primary/10 md:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground">Contract #1042</p>
            <p className="mt-0.5 font-semibold">Mobile app UI redesign</p>
          </div>
          <Badge className="bg-primary/10 text-primary hover:bg-primary/10">Funded</Badge>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div className="flex -space-x-2">
            <span className="flex size-8 items-center justify-center rounded-full border-2 border-card bg-sky-500 text-xs font-semibold text-white">
              RK
            </span>
            <span className="flex size-8 items-center justify-center rounded-full border-2 border-card bg-amber-500 text-xs font-semibold text-white">
              AP
            </span>
          </div>
          <p className="text-sm text-muted-foreground">Ravi (client) · Asha (freelancer)</p>
        </div>

        <div className="mt-6">
          <div className="flex gap-1.5">
            {LIFECYCLE.map((step, index) => (
              <div
                key={step.title}
                className={cn('h-1.5 flex-1 rounded-full', index < 3 ? 'bg-primary' : 'bg-muted')}
              />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-5 text-[10px] text-muted-foreground sm:text-xs">
            {LIFECYCLE.map((step, index) => (
              <span key={step.title} className={cn(index === 2 && 'font-medium text-foreground')}>
                {step.title}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between rounded-xl bg-muted/60 p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <LockIcon className="size-4" />
            </span>
            <div>
              <p className="text-xs text-muted-foreground">Held in escrow</p>
              <p className="text-lg font-semibold tabular-nums">$1,200.00</p>
            </div>
          </div>
          <p className="text-right text-xs text-muted-foreground">
            Due
            <br />
            <span className="font-medium text-foreground">Dec 20</span>
          </p>
        </div>

        <div className="mt-5 space-y-2 text-sm">
          <p className="w-fit max-w-[80%] rounded-2xl rounded-bl-sm bg-muted px-3 py-2">
            First screens are ready, have a look 👀
          </p>
          <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground">
            Love it. Ship the rest!
          </p>
        </div>
      </div>

      <div className="absolute -top-5 -right-2 hidden items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-lg sm:flex md:-right-8">
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/15 text-primary">
          <CheckIcon className="size-4" />
        </span>
        <div>
          <p className="text-sm font-medium">Payment released</p>
          <p className="text-xs text-muted-foreground">$1,080.00 is on its way to your bank</p>
        </div>
      </div>

      <div className="absolute -bottom-5 -left-2 hidden items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm shadow-lg sm:flex md:-left-8">
        <ClockIcon className="size-4 text-primary" />
        Auto-release in <span className="font-semibold">6 days</span>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
      <div className="pointer-events-none absolute top-0 left-1/2 -z-10 h-[28rem] w-[56rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />

      <div className="mx-auto grid max-w-6xl items-center gap-16 px-4 pt-16 pb-24 md:px-6 md:pt-24 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <Badge
            variant="outline"
            className="gap-2 rounded-full bg-background/60 px-3 py-1 font-normal backdrop-blur"
          >
            <span className="size-1.5 rounded-full bg-primary" />
            Every payment protected by escrow
          </Badge>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Do great work. <span className="text-primary">Get paid.</span> Every time.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
            FreelanceHub holds the client’s payment in escrow before work begins and releases it the
            moment the work is approved, so no project ends unpaid.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" asChild className="h-11 px-6">
              <Link to="/signup?role=FREELANCER">
                Find work <ArrowRightIcon />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="h-11 px-6">
              <Link to="/signup?role=EMPLOYER">Hire talent</Link>
            </Button>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {['Free to join', 'Payouts via Stripe', 'Fees shown before you commit'].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <CheckIcon className="size-4 text-primary" /> {item}
              </li>
            ))}
          </ul>
        </div>

        <ProductPreview />
      </div>
    </section>
  );
}

function Guarantees() {
  return (
    <section className="border-y bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 md:px-6 lg:grid-cols-4">
        {GUARANTEES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" />
            </span>
            <div>
              <p className="font-medium">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SectionHeading({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance md:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-lg text-pretty text-muted-foreground">{text}</p>
    </div>
  );
}

function Comparison() {
  const usual = [
    'Deliver first, then chase the payment',
    'Partial payments and endless excuses',
    'No record of what was agreed',
    'Chat scattered across five apps',
  ];
  const withUs = [
    'The full price is secured before you start',
    'Paid the moment the work is approved',
    'Price, fees and chat live in one contract',
    'Silent client? Auto-release after 7 days',
  ];

  return (
    <section className="mx-auto max-w-6xl px-4 py-24 md:px-6">
      <SectionHeading
        eyebrow="Why FreelanceHub"
        title="Freelancing without the payment anxiety"
        text="Too many freelancers finish a project and never see the full payment. Escrow flips the order: the money is secured first."
      />
      <div className="mt-14 grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border bg-card p-8">
          <p className="font-semibold text-muted-foreground">The usual way</p>
          <ul className="mt-6 space-y-4">
            {usual.map((item) => (
              <li key={item} className="flex gap-3 text-muted-foreground">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <XIcon className="size-3.5" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-8 shadow-lg shadow-primary/5">
          <p className="flex items-center gap-2 font-semibold text-primary">
            <SparklesIcon className="size-4" /> With FreelanceHub
          </p>
          <ul className="mt-6 space-y-4">
            {withUs.map((item) => (
              <li key={item} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <CheckIcon className="size-3.5" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const [audience, setAudience] = useState<keyof typeof HOW_IT_WORKS>('employers');

  return (
    <section id="how-it-works" className="scroll-mt-20 border-y bg-muted/30 py-24">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <SectionHeading
          eyebrow="How it works"
          title="Four steps from idea to paid"
          text="The same simple flow for every project, whichever side you're on."
        />
        <div className="mt-10 flex justify-center">
          <div className="inline-flex rounded-full border bg-background p-1">
            {(['employers', 'freelancers'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setAudience(key)}
                className={cn(
                  'rounded-full px-5 py-2 text-sm font-medium capitalize transition-colors',
                  audience === key
                    ? 'bg-primary text-primary-foreground shadow'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                For {key}
              </button>
            ))}
          </div>
        </div>
        <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS[audience].map((step, index) => (
            <li key={step.title} className="relative rounded-2xl border bg-card p-6">
              <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {index + 1}
              </span>
              <p className="mt-5 font-semibold">{step.title}</p>
              <p className="mt-2 text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function EscrowLifecycle() {
  return (
    <section id="escrow" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 md:px-6">
      <SectionHeading
        eyebrow="The escrow lifecycle"
        title="Money only moves when the rules say so"
        text="Escrow isn’t about trusting the other person. It’s about clear rules for what can happen to the money, and when."
      />

      <ol className="relative mt-16 grid gap-8 md:grid-cols-5 md:gap-4">
        <div className="absolute top-5 right-[10%] left-[10%] hidden h-0.5 bg-gradient-to-r from-primary/30 via-primary to-primary/30 md:block" />
        {LIFECYCLE.map((step, index) => (
          <li
            key={step.title}
            className="relative flex gap-4 md:flex-col md:items-center md:text-center"
          >
            <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border-4 border-background bg-primary text-sm font-semibold text-primary-foreground">
              {index + 1}
            </span>
            <div>
              <p className="font-semibold">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-14 grid gap-4 md:grid-cols-2">
        <div className="flex gap-4 rounded-2xl border bg-card p-6">
          <RotateCcwIcon className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="font-medium">Need changes?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The client can request changes. The contract goes back to “In progress” and the money
              stays locked.
            </p>
          </div>
        </div>
        <div className="flex gap-4 rounded-2xl border bg-card p-6">
          <ScaleIcon className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="font-medium">Can’t agree?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Open a dispute: the auto-release stops, and an admin reads both sides and the chat,
              then releases the money or refunds it.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20 border-y bg-muted/30 py-24">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <SectionHeading
          eyebrow="Features"
          title="Everything a project needs, in one place"
          text="From the first bid to the final payout, without switching tools."
        />
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="group rounded-2xl border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <Icon className="size-5" />
              </span>
              <p className="mt-5 font-semibold">{title}</p>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Fees() {
  const rows = [
    { label: 'Project price', value: '$1,000.00' },
    { label: 'Employer pays into escrow', value: '$1,000.00', strong: true },
    { label: 'Freelancer fee (10%)', value: '− $100.00', muted: true },
    { label: 'Freelancer receives', value: '$900.00', strong: true, accent: true },
  ];

  return (
    <section
      id="fees"
      className="mx-auto grid max-w-6xl scroll-mt-20 items-center gap-12 px-4 py-24 md:px-6 lg:grid-cols-2"
    >
      <div>
        <p className="text-sm font-semibold text-primary">Fees</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
          Free to join. Pay only when you hire.
        </h2>
        <p className="mt-4 text-lg text-muted-foreground">
          No subscriptions and no listing fees. Employers pay the project price, nothing more.
          Freelancers pay a 10% fee from the price, and both sides see the exact numbers before
          anyone commits.
        </p>
        <ul className="mt-8 space-y-3">
          {[
            'No monthly plans',
            'No fee to post a job or send a bid',
            'Full refund when a project is cancelled',
          ].map((item) => (
            <li key={item} className="flex items-center gap-3">
              <CheckIcon className="size-5 text-primary" /> {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border bg-card p-6 shadow-xl shadow-primary/5 md:p-8">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Example breakdown</p>
          <Badge variant="secondary" className="font-normal">
            No employer fee
          </Badge>
        </div>
        <dl className="mt-6 divide-y">
          {rows.map((row) => (
            <div key={row.label} className="flex justify-between py-3 text-sm">
              <dt className={row.muted ? 'text-muted-foreground' : 'font-medium'}>{row.label}</dt>
              <dd
                className={cn(
                  'tabular-nums',
                  row.muted && 'text-muted-foreground',
                  row.strong && 'font-semibold',
                  row.accent && 'text-primary',
                )}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t bg-muted/30 py-24">
      <div className="mx-auto max-w-3xl px-4 md:px-6">
        <SectionHeading
          eyebrow="FAQ"
          title="Questions, answered"
          text="Still unsure? Here are the basics."
        />
        <div className="mt-12 space-y-3">
          {FAQS.map(({ q, a }) => (
            <details key={q} className="group rounded-xl border bg-card px-5 py-4 open:shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 md:px-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-emerald-800 px-6 py-16 text-center text-white md:px-16">
        <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-white/10 blur-2xl" />
        <h2 className="relative text-3xl font-semibold tracking-tight text-balance md:text-4xl">
          Your next project, paid in full.
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-emerald-50/90">
          Join as a freelancer to find work you’ll be paid for, or as an employer to hire with
          confidence.
        </p>
        <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button
            size="lg"
            asChild
            className="h-11 bg-white px-6 text-emerald-800 hover:bg-emerald-50"
          >
            <Link to="/signup?role=FREELANCER">
              Join as a freelancer <ArrowRightIcon />
            </Link>
          </Button>
          <Button
            size="lg"
            variant="outline"
            asChild
            className="h-11 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
          >
            <Link to="/signup?role=EMPLOYER">Hire talent</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-6">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">
            Escrow-protected freelancing for IT projects.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="hover:text-foreground">
              {link.label}
            </a>
          ))}
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted-foreground md:px-6">
          © {CURRENT_YEAR} FreelanceHub · A portfolio project. Payments run in Stripe test mode and
          no real money moves.
        </p>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------- page

export default function LandingPage() {
  return (
    <div className="min-h-svh bg-background">
      <Header />
      <main>
        <Hero />
        <Guarantees />
        <Comparison />
        <HowItWorks />
        <EscrowLifecycle />
        <Features />
        <Fees />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
