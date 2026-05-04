'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const cards = [
  { href: '/admin/users', title: 'Users & Roles', desc: 'Manage team members and permissions.' },
  { href: '/admin/jobs', title: 'Job runs', desc: 'BullMQ queue runs and recent job status.' },
  { href: '/admin/settings', title: 'Settings', desc: 'Data sources and system configuration.' },
];

export default function AdminPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {cards.map((c) => (
          <Link key={c.href} href={c.href}>
            <Card className="h-full hover:border-primary/50 transition-colors">
              <CardHeader>
                <CardTitle className="text-base">{c.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{c.desc}</CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
