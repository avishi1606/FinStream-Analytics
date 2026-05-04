import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type KpiAccent = 'emerald' | 'cyan' | 'violet' | 'amber' | 'sky' | 'rose' | 'indigo';

type KpiCardProps = {
  title: string;
  value: string | number;
  delta?: string;
  hint?: string;
  accent?: KpiAccent;
  className?: string;
};

const ACCENT: Record<KpiAccent, { bg: string; bar: string; value: string; ring: string }> = {
  emerald: {
    bg: 'bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent',
    bar: 'bg-emerald-400',
    value: 'text-emerald-300',
    ring: 'ring-emerald-500/20',
  },
  cyan: {
    bg: 'bg-gradient-to-br from-cyan-500/15 via-cyan-500/5 to-transparent',
    bar: 'bg-cyan-400',
    value: 'text-cyan-300',
    ring: 'ring-cyan-500/20',
  },
  violet: {
    bg: 'bg-gradient-to-br from-violet-500/15 via-violet-500/5 to-transparent',
    bar: 'bg-violet-400',
    value: 'text-violet-300',
    ring: 'ring-violet-500/20',
  },
  amber: {
    bg: 'bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent',
    bar: 'bg-amber-400',
    value: 'text-amber-300',
    ring: 'ring-amber-500/20',
  },
  sky: {
    bg: 'bg-gradient-to-br from-sky-500/15 via-sky-500/5 to-transparent',
    bar: 'bg-sky-400',
    value: 'text-sky-300',
    ring: 'ring-sky-500/20',
  },
  rose: {
    bg: 'bg-gradient-to-br from-rose-500/15 via-rose-500/5 to-transparent',
    bar: 'bg-rose-400',
    value: 'text-rose-300',
    ring: 'ring-rose-500/20',
  },
  indigo: {
    bg: 'bg-gradient-to-br from-indigo-500/15 via-indigo-500/5 to-transparent',
    bar: 'bg-indigo-400',
    value: 'text-indigo-300',
    ring: 'ring-indigo-500/20',
  },
};

export function KpiCard({ title, value, delta, hint, accent, className }: KpiCardProps) {
  const a = accent ? ACCENT[accent] : null;
  return (
    <Card
      className={cn(
        'relative h-full overflow-hidden ring-1 transition-all hover:shadow-lg hover:-translate-y-0.5',
        a ? a.bg : 'bg-card',
        a ? a.ring : 'ring-border',
        className,
      )}
    >
      {a && <div className={cn('absolute left-0 top-0 h-full w-1', a.bar)} aria-hidden />}
      <CardHeader className="pb-2 pl-5">
        <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pl-5">
        <div className={cn('text-4xl font-semibold tabular-nums leading-tight', a ? a.value : 'text-foreground')}>
          {value}
        </div>
        {delta && <div className="text-xs text-muted-foreground mt-1">{delta}</div>}
        {hint && <div className="text-[11px] uppercase tracking-wide text-muted-foreground mt-2">{hint}</div>}
      </CardContent>
    </Card>
  );
}
