import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  UserCheckIcon,
  UserXIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { getInitials } from '@/components/shared';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { UserRole } from '@/features/auth/authApi';
import { formatDate } from '@/features/contracts/contractsApi';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type { ApiError } from '@/lib/axios';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';
import { useGetAdminUsersQuery, useSetUserSuspendedMutation, type AdminUser } from './adminApi';

const ALL_ROLES = 'ALL';
const ROLE_LABEL: Record<UserRole, string> = {
  FREELANCER: 'Freelancer',
  EMPLOYER: 'Employer',
  ADMIN: 'Admin',
};

/**
 * Suspend or unsuspend one user, with a confirm dialog (spec §3.12). A suspended user can't
 * log in, and their open tabs log out on their next request (the API answers 401).
 */
function SuspendButton({ user }: { user: AdminUser }) {
  const [setUserSuspended, { isLoading }] = useSetUserSuspendedMutation();
  const [open, setOpen] = useState(false);
  const suspend = user.status === 'ACTIVE';

  const onConfirm = async () => {
    try {
      await setUserSuspended({ id: user.id, suspended: suspend }).unwrap();
      toast.success(
        suspend ? `${user.fullName} is suspended.` : `${user.fullName} can log in again.`,
      );
    } catch (error) {
      toast.error((error as ApiError).message);
    }
    setOpen(false);
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant={suspend ? 'outline' : 'secondary'} size="sm">
          {suspend ? <UserXIcon /> : <UserCheckIcon />} {suspend ? 'Suspend' : 'Unsuspend'}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {suspend ? `Suspend ${user.fullName}?` : `Unsuspend ${user.fullName}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {suspend
              ? 'They can’t log in any more, and any open tab logs out on its next click. Their contracts, jobs and bids stay as they are, and money already in escrow keeps its rules.'
              : 'They can log in and use FreelanceHub again.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Back</AlertDialogCancel>
          <Button
            variant={suspend ? 'destructive' : 'default'}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? 'Saving…' : suspend ? 'Suspend' : 'Unsuspend'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Users (spec §3.12): search by name or email, filter by role, 20 per page. Filters live in the URL. */
export default function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') ?? '';
  const role = (searchParams.get('role') as UserRole | null) ?? undefined;
  const page = Number(searchParams.get('page')) || 1;
  const [searchText, setSearchText] = useState(search);
  const debouncedSearch = useDebouncedValue(searchText.trim(), 400);
  const { data, isLoading, isFetching, isError, refetch } = useGetAdminUsersQuery({
    search: search || undefined,
    role,
    page,
  });

  /** Changes one filter in the URL. Any new filter goes back to page 1. */
  const updateFilters = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setSearchParams(next);
  };

  // Like Find work: 400 ms after typing stops, the search goes into the URL.
  useEffect(() => {
    if (debouncedSearch === (searchParams.get('search') ?? '')) return;
    const next = new URLSearchParams(searchParams);
    if (debouncedSearch) next.set('search', debouncedSearch);
    else next.delete('search');
    next.delete('page');
    setSearchParams(next, { replace: true });
  }, [debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Everyone on FreelanceHub. Suspend an account to stop it logging in.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search a name or an email"
            className="pl-9"
            aria-label="Search users"
          />
        </div>
        <Select
          value={role ?? ALL_ROLES}
          onValueChange={(value) =>
            updateFilters({ role: value === ALL_ROLES ? undefined : value })
          }
        >
          <SelectTrigger className="sm:w-44" aria-label="Role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_ROLES}>All roles</SelectItem>
            {Object.entries(ROLE_LABEL).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : isError || !data ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load the users.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : data.users.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center text-sm text-muted-foreground">
          No users match. Try another name or email.
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {data.total} {data.total === 1 ? 'user' : 'users'}
          </p>
          <div
            className={cn('overflow-x-auto rounded-xl border bg-card', isFetching && 'opacity-60')}
          >
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.users.map((user) => (
                  <tr key={user.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8">
                          {user.avatarUrl && (
                            <AvatarImage
                              src={getCloudinaryThumbnail(user.avatarUrl, 64, 64)}
                              alt=""
                            />
                          )}
                          <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                            {getInitials(user.fullName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{user.fullName}</p>
                          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{ROLE_LABEL[user.role]}</td>
                    <td className="px-4 py-3">
                      {user.status === 'ACTIVE' ? (
                        <Badge className="border-0 bg-emerald-500/10 text-emerald-600">
                          Active
                        </Badge>
                      ) : (
                        <Badge className="border-0 bg-destructive/10 text-destructive">
                          Suspended
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatDate(user.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {user.role === 'ADMIN' ? (
                        <span className="text-xs text-muted-foreground">–</span>
                      ) : (
                        <SuspendButton user={user} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateFilters({ page: String(page - 1) })}
              >
                <ChevronLeftIcon /> Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => updateFilters({ page: String(page + 1) })}
              >
                Next <ChevronRightIcon />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
