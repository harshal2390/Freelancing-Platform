import { StatusBadge, type BadgeStatus } from '../components/StatusBadge';
import { useHealthStatus, type HealthCheckState } from '../hooks/useHealthStatus';

interface BadgeView {
  status: BadgeStatus;
  text: string;
}

function getApiBadge(state: HealthCheckState): BadgeView {
  if (state.phase === 'checking') return { status: 'checking', text: 'checking…' };
  if (state.phase === 'unreachable') return { status: 'down', text: 'unreachable' };
  return { status: 'ok', text: 'ok' };
}

function getDatabaseBadge(state: HealthCheckState): BadgeView {
  if (state.phase === 'checking') return { status: 'checking', text: 'checking…' };
  if (state.phase === 'unreachable') return { status: 'unknown', text: 'unknown' };
  return state.health.database === 'ok'
    ? { status: 'ok', text: 'ok' }
    : { status: 'down', text: 'down' };
}

/** Slice 1 page: proves the frontend, the API and the database are connected. */
export function HealthStatusPage() {
  const { state, checkHealth } = useHealthStatus();
  const apiBadge = getApiBadge(state);
  const databaseBadge = getDatabaseBadge(state);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <section className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-2xl font-bold text-slate-900">FreelanceHub</h1>
        <p className="mt-1 text-sm text-slate-500">System status</p>

        <div className="mt-4 divide-y divide-slate-100">
          <StatusBadge label="API" status={apiBadge.status} text={apiBadge.text} />
          <StatusBadge label="Database" status={databaseBadge.status} text={databaseBadge.text} />
        </div>

        <button
          type="button"
          onClick={() => void checkHealth()}
          disabled={state.phase === 'checking'}
          className="mt-6 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Check again
        </button>
      </section>
    </main>
  );
}
