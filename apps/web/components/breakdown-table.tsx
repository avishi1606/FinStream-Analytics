'use client';

import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';

export type BreakdownRow = {
  key: Record<string, unknown> | string;
  /** Numerator count (e.g. # successful orders) */
  num: number;
  /** Denominator count (e.g. # total orders) */
  den: number;
  /** Final rate, already multiplied per the engine config (PERCENT, RATIO, …) */
  rate: number;
  /** Optional numerator sum in money/value terms (e.g. fees in EUR). */
  numerator?: number;
  /** Optional denominator sum in money/value terms (e.g. captures in EUR). */
  denominator?: number;
};

type SortKey = 'key' | 'den' | 'num' | 'rate' | 'numerator' | 'denominator';
type SortDir = 'asc' | 'desc';

function fmtKey(k: BreakdownRow['key']): string {
  if (typeof k === 'string') return k;
  return Object.values(k)
    .map((v) => (v == null || v === '' ? '(unknown)' : String(v)))
    .join(' / ');
}

function keyColumns(rows: BreakdownRow[]): string[] {
  for (const r of rows) {
    if (typeof r.key === 'object' && r.key !== null) return Object.keys(r.key);
  }
  return [];
}

function fmtMoney(n: number, currency?: string) {
  const fixed = Math.abs(n) >= 1000
    ? n.toLocaleString(undefined, { maximumFractionDigits: 0 })
    : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return currency ? `${fixed} ${currency}` : fixed;
}

export function BreakdownTable({
  rows,
  groupBy,
  unit = 'PERCENT',
  numLabel = 'Successes',
  denLabel = 'Orders',
  numAmountLabel,
  denAmountLabel,
  baseCurrency,
  filterPlaceholder,
}: {
  rows: BreakdownRow[];
  groupBy?: string[];
  unit?: string;
  /** Header for the numerator-count column. */
  numLabel?: string;
  /** Header for the denominator-count column (also drives the "Min …" filter label). */
  denLabel?: string;
  /** When set, show numerator-sum column with this header (e.g. "Fees (EUR)"). */
  numAmountLabel?: string;
  /** When set, show denominator-sum column with this header (e.g. "Captures (EUR)"). */
  denAmountLabel?: string;
  /** Optional currency suffix on amount columns when *AmountLabel are not given. */
  baseCurrency?: string;
  filterPlaceholder?: string;
}) {
  const hasAmounts = rows.some((r) => r.numerator != null || r.denominator != null);

  const [sortKey, setSortKey] = useState<SortKey>(hasAmounts ? 'denominator' : 'den');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [filter, setFilter] = useState('');
  const [minDen, setMinDen] = useState<number>(0);

  const cols = groupBy && groupBy.length ? groupBy : keyColumns(rows);

  const sorted = useMemo(() => {
    const f = filter.trim().toLowerCase();
    let out = rows.filter((r) => r.den >= minDen);
    if (f) out = out.filter((r) => fmtKey(r.key).toLowerCase().includes(f));
    out = [...out].sort((a, b) => {
      let av: string | number;
      let bv: string | number;
      if (sortKey === 'key') {
        av = fmtKey(a.key);
        bv = fmtKey(b.key);
      } else if (sortKey === 'numerator') {
        av = a.numerator ?? 0;
        bv = b.numerator ?? 0;
      } else if (sortKey === 'denominator') {
        av = a.denominator ?? 0;
        bv = b.denominator ?? 0;
      } else {
        av = a[sortKey];
        bv = b[sortKey];
      }
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return out;
  }, [rows, sortKey, sortDir, filter, minDen]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(k);
      setSortDir(k === 'key' ? 'asc' : 'desc');
    }
  };

  const arrow = (k: SortKey) => (sortKey === k ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');

  const fmtRate = (n: number) => (unit === 'PERCENT' ? `${n.toFixed(2)}%` : n.toFixed(4));

  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No breakdown data on the latest result.</p>;
  }

  const denAmountHeader = denAmountLabel ?? (baseCurrency ? `Denominator (${baseCurrency})` : 'Denominator');
  const numAmountHeader = numAmountLabel ?? (baseCurrency ? `Numerator (${baseCurrency})` : 'Numerator');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="bd-filter">
            Filter
          </label>
          <Input
            id="bd-filter"
            placeholder={filterPlaceholder ?? 'e.g. United Kingdom'}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-8 w-56"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="bd-mindem">
            Min {denLabel.toLowerCase()}
          </label>
          <Input
            id="bd-mindem"
            type="number"
            min={0}
            value={minDen}
            onChange={(e) => setMinDen(Number(e.target.value) || 0)}
            className="h-8 w-24"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {sorted.length} of {rows.length} groups
        </span>
      </div>
      <div className="overflow-x-auto rounded border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="cursor-pointer px-3 py-2" onClick={() => toggleSort('key')}>
                {cols.length ? cols.join(' / ') : 'Group'}
                {arrow('key')}
              </th>
              {hasAmounts && (
                <th
                  className="cursor-pointer px-3 py-2 text-right tabular-nums"
                  onClick={() => toggleSort('denominator')}
                >
                  {denAmountHeader}
                  {arrow('denominator')}
                </th>
              )}
              {hasAmounts && (
                <th
                  className="cursor-pointer px-3 py-2 text-right tabular-nums"
                  onClick={() => toggleSort('numerator')}
                >
                  {numAmountHeader}
                  {arrow('numerator')}
                </th>
              )}
              <th
                className="cursor-pointer px-3 py-2 text-right tabular-nums"
                onClick={() => toggleSort('den')}
              >
                {denLabel}
                {arrow('den')}
              </th>
              <th
                className="cursor-pointer px-3 py-2 text-right tabular-nums"
                onClick={() => toggleSort('num')}
              >
                {numLabel}
                {arrow('num')}
              </th>
              <th
                className="cursor-pointer px-3 py-2 text-right tabular-nums"
                onClick={() => toggleSort('rate')}
              >
                Rate{arrow('rate')}
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => (
              <tr key={i} className="border-t">
                <td className="px-3 py-1.5">{fmtKey(r.key)}</td>
                {hasAmounts && (
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {r.denominator != null ? fmtMoney(r.denominator, baseCurrency) : '—'}
                  </td>
                )}
                {hasAmounts && (
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {r.numerator != null ? fmtMoney(r.numerator, baseCurrency) : '—'}
                  </td>
                )}
                <td className="px-3 py-1.5 text-right tabular-nums">{r.den.toLocaleString()}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{r.num.toLocaleString()}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtRate(r.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
