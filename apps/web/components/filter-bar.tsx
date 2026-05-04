'use client';

import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Filter } from 'lucide-react';

export function FilterBar() {
  return (
    <div className="flex items-center gap-2 rounded-md border bg-background p-2">
      <Filter className="h-4 w-4 text-muted-foreground" />
      <Input
        placeholder="Date range, gateway, payment method…"
        className="h-8 w-72 border-0 shadow-none focus-visible:ring-0"
      />
      <div className="ml-auto flex gap-2">
        <Button size="sm" variant="outline">
          Reset
        </Button>
        <Button size="sm">Apply</Button>
      </div>
    </div>
  );
}
