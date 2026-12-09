import { CheckCircle2Icon, LockIcon } from 'lucide-react';
import { Outlet } from 'react-router';
import { Logo, ThemeToggle } from '@/components/shared';

const PROMISES = [
  'The client funds the full project before you start',
  'Money is released on approval, or automatically after 7 days',
  'Disagreements go to a fair, two-sided dispute process',
];

/** Split screen for login and signup: form on the left, brand panel on the right. */
export default function AuthLayout() {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col p-6 md:p-10">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>
      </div>

      <aside className="relative hidden overflow-hidden bg-zinc-950 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -top-40 -right-40 size-[32rem] rounded-full bg-emerald-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-48 -left-24 size-[28rem] rounded-full bg-emerald-700/20 blur-3xl" />

        <div className="relative max-w-md">
          <p className="text-sm font-medium text-emerald-400">Escrow-protected freelancing</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance">
            Every project is paid for before the work begins.
          </h2>
          <ul className="mt-8 space-y-4">
            {PROMISES.map((promise) => (
              <li key={promise} className="flex gap-3 text-zinc-300">
                <CheckCircle2Icon className="mt-0.5 size-5 shrink-0 text-emerald-400" />
                {promise}
              </li>
            ))}
          </ul>
        </div>

        {/* Product preview: what a funded contract looks like. */}
        <div className="relative rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Mobile app UI redesign</span>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
              Funded
            </span>
          </div>
          <div className="mt-4 flex items-center gap-1.5">
            {[true, true, true, false, false].map((done, index) => (
              <div
                key={index}
                className={
                  done
                    ? 'h-1.5 flex-1 rounded-full bg-emerald-400'
                    : 'h-1.5 flex-1 rounded-full bg-white/15'
                }
              />
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2 text-sm text-zinc-300">
            <LockIcon className="size-4 text-emerald-400" />
            <span>
              <span className="font-semibold text-white">$1,200.00</span> held safely in escrow
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
