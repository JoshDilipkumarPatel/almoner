'use client';

import { Activity, Bot, LayoutDashboard, Store } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from '@/lib/auth-client';
import { hasAdminRole } from '@/lib/business/engagement';
import { cn } from '@/lib/utils';

const baseNavItems = [
  {
    href: '/dashboard',
    label: 'Overview',
    icon: LayoutDashboard,
    adminOnly: false,
  },
  {
    href: '/dashboard/agents',
    label: 'Agents',
    icon: Bot,
    adminOnly: false,
  },
  { href: '/dashboard/vendors', label: 'Approved vendors', icon: Store, adminOnly: false },
  {
    href: '/dashboard/engagement',
    label: 'Engagement',
    icon: Activity,
    adminOnly: true,
  },
];

export function DashboardNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const isAdmin = hasAdminRole(session?.user?.role);
  const navItems = baseNavItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <nav
      aria-label="Dashboard"
      className="flex gap-2 overflow-x-auto pb-1 lg:grid lg:overflow-visible lg:pb-0"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href ||
          (item.href !== '/dashboard' && pathname?.startsWith(`${item.href}/`));

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-10 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors',
              active
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
