'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Beaker,
  BookOpenText,
  LayoutDashboard,
  Settings,
  Sparkles,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const items = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/metrics', label: 'Metrics', icon: BarChart3 },
  { href: '/analysis-lab', label: 'Analysis Lab', icon: Beaker },
  { href: '/data-dictionary', label: 'Data Dictionary', icon: BookOpenText },
  { href: '/uploads', label: 'Uploads', icon: Upload },
  { href: '/ai-insights', label: 'AI Insights', icon: Sparkles },
  { href: '/admin', label: 'Admin', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex md:w-60 shrink-0 flex-col border-r border-border/60 bg-gradient-to-b from-indigo-500/[0.06] via-violet-500/[0.03] to-transparent backdrop-blur">
      <div className="flex h-14 items-center gap-2 border-b border-border/60 px-4 font-semibold">
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-br from-indigo-400 via-violet-400 to-fuchsia-400 shadow-[0_0_12px_rgba(167,139,250,0.6)]" />
        <span className="bg-gradient-to-r from-indigo-200 via-violet-200 to-fuchsia-200 bg-clip-text text-transparent">
          Paymentsx Analytics
        </span>
      </div>
      <nav className="flex-1 space-y-1 p-2">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'group relative flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-indigo-500/10 hover:text-foreground',
                active &&
                  'bg-gradient-to-r from-indigo-500/20 via-violet-500/10 to-transparent text-foreground shadow-sm',
              )}
            >
              {active && (
                <span
                  aria-hidden
                  className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-gradient-to-b from-indigo-400 to-fuchsia-400"
                />
              )}
              <Icon
                className={cn(
                  'h-4 w-4 transition-colors',
                  active ? 'text-indigo-300' : 'text-muted-foreground group-hover:text-indigo-300',
                )}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
