'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fetchMe, type Me } from '@/lib/auth';

export function Header() {
  const { theme, setTheme } = useTheme();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetchMe().then(setMe);
    const onFocus = () => fetchMe().then(setMe);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  return (
    <header className="flex h-14 items-center gap-3 border-b bg-background px-4">
      <div className="md:hidden font-semibold">Paymentsx</div>
      <div className="ml-auto flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label="Toggle theme"
        >
          <Sun className="h-4 w-4 dark:hidden" />
          <Moon className="hidden h-4 w-4 dark:block" />
        </Button>
        {me ? <span className="text-sm text-muted-foreground">{me.email}</span> : null}
      </div>
    </header>
  );
}
