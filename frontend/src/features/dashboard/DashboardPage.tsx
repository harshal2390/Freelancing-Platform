import {
  BriefcaseIcon,
  CheckCircle2Icon,
  CircleIcon,
  FileTextIcon,
  InboxIcon,
  LockIcon,
  SendIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useGetMeQuery, type UserRole } from '@/features/auth/authApi';

interface Stat {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
}

interface Step {
  label: string;
  done: boolean;
  slice?: string;
}

// Numbers are 0 until the features that produce them exist (jobs, bids, contracts).
const STATS: Record<UserRole, Stat[]> = {
  FREELANCER: [
    { label: 'Active contracts', value: '0', hint: 'Projects in progress', icon: FileTextIcon },
    { label: 'Pending bids', value: '0', hint: 'Waiting for a reply', icon: SendIcon },
    {
      label: 'In escrow for you',
      value: '$0.00',
      hint: 'Secured, not yet released',
      icon: LockIcon,
    },
    { label: 'Total earned', value: '$0.00', hint: 'Paid out to your bank', icon: TrendingUpIcon },
  ],
  EMPLOYER: [
    { label: 'Open jobs', value: '0', hint: 'Accepting bids', icon: BriefcaseIcon },
    { label: 'New bids', value: '0', hint: 'To review', icon: UsersIcon },
    { label: 'Active contracts', value: '0', hint: 'Work in progress', icon: FileTextIcon },
    { label: 'In escrow', value: '$0.00', hint: 'Held until you approve', icon: WalletIcon },
  ],
  ADMIN: [
    { label: 'Total in escrow', value: '$0.00', hint: 'Across all contracts', icon: LockIcon },
    { label: 'Open disputes', value: '0', hint: 'Need a decision', icon: UsersIcon },
    { label: 'Active contracts', value: '0', hint: 'Platform-wide', icon: FileTextIcon },
    { label: 'Users', value: '–', hint: 'Freelancers + employers', icon: UsersIcon },
  ],
};

const GETTING_STARTED: Record<UserRole, Step[]> = {
  FREELANCER: [
    { label: 'Create your account', done: true },
    { label: 'Complete your profile', done: false, slice: 'Slice 3' },
    { label: 'Connect Stripe to get paid', done: false, slice: 'Slice 4' },
    { label: 'Place your first bid', done: false, slice: 'Slice 4' },
  ],
  EMPLOYER: [
    { label: 'Create your account', done: true },
    { label: 'Post your first job', done: false, slice: 'Slice 3' },
    { label: 'Hire a freelancer from the bids', done: false, slice: 'Slice 5' },
    { label: 'Fund the contract into escrow', done: false, slice: 'Slice 5' },
  ],
  ADMIN: [{ label: 'Admin tools', done: false, slice: 'Slice 9' }],
};

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { data: user } = useGetMeQuery();
  if (!user) return null;

  const steps = GETTING_STARTED[user.role];
  const doneCount = steps.filter((step) => step.done).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {getGreeting()}, {user.fullName.split(' ')[0]} 👋
        </h1>
        <p className="mt-1 text-muted-foreground">Here's what's happening with your work.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS[user.role].map(({ label, value, hint, icon: Icon }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardDescription>{label}</CardDescription>
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4" />
              </span>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Getting started</CardTitle>
            <CardDescription>
              {doneCount} of {steps.length} steps complete
            </CardDescription>
            <div className="mt-2 h-1.5 rounded-full bg-muted">
              <div
                className="h-1.5 rounded-full bg-primary transition-all"
                style={{ width: `${(doneCount / steps.length) * 100}%` }}
              />
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {steps.map(({ label, done, slice }) => (
                <li key={label} className="flex items-center gap-3 text-sm">
                  {done ? (
                    <CheckCircle2Icon className="size-5 shrink-0 text-primary" />
                  ) : (
                    <CircleIcon className="size-5 shrink-0 text-muted-foreground/50" />
                  )}
                  <span className={done ? 'text-muted-foreground line-through' : ''}>{label}</span>
                  {slice && (
                    <Badge variant="secondary" className="ml-auto font-normal">
                      {slice}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Bids, payments and messages will show up here.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <InboxIcon className="size-6 text-muted-foreground" />
            </span>
            <p className="mt-4 font-medium">No activity yet</p>
            <p className="mt-1 max-w-xs text-sm text-muted-foreground">
              {user.role === 'EMPLOYER'
                ? 'Once you post a job, new bids and contract updates will appear here.'
                : 'Once you start bidding, replies and payments will appear here.'}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
