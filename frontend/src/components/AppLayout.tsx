import {
  BriefcaseIcon,
  FileTextIcon,
  GavelIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PencilIcon,
  MessageSquareIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { toast } from 'sonner';
import { baseApi } from '@/app/api';
import { useAppDispatch } from '@/app/store';
import { getInitials, Logo, ThemeToggle } from '@/components/shared';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useGetMeQuery, type User, type UserRole } from '@/features/auth/authApi';
import { loggedOut } from '@/features/auth/authSlice';
import { socket } from '@/lib/socket';
import { cn, getCloudinaryThumbnail, isStripeTestMode } from '@/lib/utils';

interface NavItem {
  label: string;
  icon: LucideIcon;
  to?: string; // no `to` = page arrives in a later slice
}

const NAV_ITEMS: Record<UserRole, NavItem[]> = {
  FREELANCER: [
    { label: 'Dashboard', icon: LayoutDashboardIcon, to: '/dashboard' },
    { label: 'Find work', icon: SearchIcon, to: '/jobs' },
    { label: 'My bids', icon: SendIcon, to: '/my-bids' },
    { label: 'Contracts', icon: FileTextIcon, to: '/contracts' },
    { label: 'Messages', icon: MessageSquareIcon, to: '/messages' },
    { label: 'Payouts', icon: WalletIcon, to: '/payouts' },
    { label: 'Profile', icon: UserIcon, to: '/profile' },
  ],
  EMPLOYER: [
    { label: 'Dashboard', icon: LayoutDashboardIcon, to: '/dashboard' },
    { label: 'My jobs', icon: BriefcaseIcon, to: '/my-jobs' },
    { label: 'Browse jobs', icon: SearchIcon, to: '/jobs' },
    { label: 'Contracts', icon: FileTextIcon, to: '/contracts' },
    { label: 'Messages', icon: MessageSquareIcon, to: '/messages' },
    { label: 'Profile', icon: UserIcon, to: '/profile' },
  ],
  ADMIN: [
    { label: 'Overview', icon: LayoutDashboardIcon, to: '/dashboard' },
    { label: 'Disputes', icon: GavelIcon, to: '/admin/disputes' },
    { label: 'Users', icon: UsersIcon, to: '/admin/users' },
    { label: 'Contracts', icon: FileTextIcon, to: '/admin/contracts' },
  ],
};

const ROLE_LABEL: Record<UserRole, string> = {
  FREELANCER: 'Freelancer',
  EMPLOYER: 'Employer',
  ADMIN: 'Admin',
};

const SIDEBAR_STORAGE_KEY = 'freelancehub.sidebarOpen';

function SidebarNav({ user, onLogOut }: { user: User; onLogOut: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 p-3">
      {user.role === 'EMPLOYER' && (
        <Button asChild className="mb-3 w-full justify-start">
          <Link to="/jobs/new">
            <PlusIcon /> Post a job
          </Link>
        </Button>
      )}
      {NAV_ITEMS[user.role].map(({ label, icon: Icon, to }) =>
        to ? (
          <NavLink
            key={label}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            <Icon className="size-4" /> {label}
          </NavLink>
        ) : (
          <span
            key={label}
            className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground/60"
          >
            <Icon className="size-4" /> {label}
            <Badge variant="outline" className="ml-auto text-[10px] font-normal">
              Soon
            </Badge>
          </span>
        ),
      )}
      <Button
        variant="ghost"
        onClick={onLogOut}
        className="mt-auto w-full justify-start gap-3 px-3 text-muted-foreground hover:text-foreground"
      >
        <LogOutIcon className="size-4" /> Log out
      </Button>
    </nav>
  );
}

/** Frame for every logged-in page: sidebar (sheet on mobile), top bar and user menu. */
export default function AppLayout() {
  const dispatch = useAppDispatch();
  const { data: user } = useGetMeQuery();
  // Desktop only: the sidebar can be closed with a button. The choice is saved in localStorage.
  const [isSidebarOpen, setIsSidebarOpen] = useState(
    () => localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'false',
  );

  // The chat doorbell (D-019, flow in ChatPanel.tsx): connected while you're logged in
  // (this layout unmounts on logout). A ring `message:new { contractId }` makes that chat and
  // the Messages page fetch again; the ring itself holds no text.
  useEffect(() => {
    const refetchChat = ({ contractId }: { contractId: string }) =>
      dispatch(baseApi.util.invalidateTags([{ type: 'Message', id: contractId }, 'Conversation']));
    // Catching up: rings sent while you were offline are lost, and a fetch fails while you're
    // offline. So every open chat fetches again when the socket (re)connects (`connect` also
    // fires after each reconnect) and when the browser is back online.
    const refetchAllChats = () =>
      dispatch(baseApi.util.invalidateTags(['Message', 'Conversation']));
    socket.on('message:new', refetchChat);
    socket.on('connect', refetchAllChats);
    window.addEventListener('online', refetchAllChats);
    socket.connect();
    return () => {
      socket.off('message:new', refetchChat);
      socket.off('connect', refetchAllChats);
      window.removeEventListener('online', refetchAllChats);
      socket.disconnect();
    };
  }, [dispatch]);

  if (!user) return null; // ProtectedRoute only renders this once the user is loaded

  const logOut = () => {
    dispatch(loggedOut());
    toast.success('You have been logged out');
  };

  const toggleSidebar = () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(!isSidebarOpen));
    setIsSidebarOpen(!isSidebarOpen);
  };

  return (
    <div
      className={cn(
        'min-h-svh bg-muted/30 lg:grid',
        isSidebarOpen ? 'lg:grid-cols-[16rem_1fr]' : 'lg:grid-cols-1',
      )}
    >
      <aside
        className={cn(
          'sticky top-0 hidden h-svh flex-col border-r bg-sidebar',
          isSidebarOpen && 'lg:flex',
        )}
      >
        <div className="flex h-16 items-center border-b px-5">
          <Logo />
        </div>
        <SidebarNav user={user} onLogOut={logOut} />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-6">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <MenuIcon />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 bg-sidebar p-0">
              <SheetTitle className="flex h-16 items-center border-b px-5">
                <Logo />
              </SheetTitle>
              <SidebarNav user={user} onLogOut={logOut} />
            </SheetContent>
          </Sheet>
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:inline-flex"
            onClick={toggleSidebar}
            aria-label={isSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          >
            {isSidebarOpen ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
          </Button>
          {!isSidebarOpen && <Logo className="hidden lg:flex" />}

          <div className="ml-auto flex items-center gap-2">
            {/* Only while the platform runs on Stripe test keys (D-022). */}
            {isStripeTestMode && (
              <Badge
                variant="outline"
                title="Payments use Stripe test mode, so no card is charged."
                className="hidden border-amber-500/40 font-normal text-amber-700 sm:inline-flex dark:text-amber-400"
              >
                Test environment
              </Badge>
            )}
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 gap-2 px-2">
                  <Avatar className="size-8">
                    {user.avatarUrl && (
                      <AvatarImage src={getCloudinaryThumbnail(user.avatarUrl, 64, 64)} alt="" />
                    )}
                    <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                      {getInitials(user.fullName)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden text-left text-sm leading-tight sm:block">
                    <span className="block font-medium">{user.fullName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {ROLE_LABEL[user.role]}
                    </span>
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="font-medium">{user.fullName}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {user.role !== 'ADMIN' && (
                  <DropdownMenuItem asChild>
                    <Link to="/profile?edit=true">
                      <PencilIcon /> Edit profile
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={logOut}>
                  <LogOutIcon /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
