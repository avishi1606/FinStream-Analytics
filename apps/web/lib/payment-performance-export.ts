export type PaymentPerformancePivotRow = {
  key: { payment_gateway?: string; payment_method?: string };
  level: 'gateway' | 'method';
  counts: {
    success?: number;
    cancelled?: number;
    failed?: number;
    fullRefund?: number;
    partialRefund?: number;
  };
  total: number;
  totalAll: number;
  rates: { successRate?: number; refundRate?: number; cancellationRate?: number };
  volume: { overall?: number; success?: number };
};

export type PaymentPerformanceGlobal = {
  all: number;
  named: number;
  buckets: Record<string, number>;
};

export type PaymentPerformanceExportInput = {
  periodStart: string;
  periodEnd: string;
  headlineSuccessRate: number;
  global?: PaymentPerformanceGlobal;
  rows: PaymentPerformancePivotRow[];
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtCount(n?: number): string {
  if (n == null || n === 0) return '';
  return n.toLocaleString();
}

function fmtPct(n?: number): string {
  if (n == null) return '';
  return n.toFixed(2);
}

function fmtVol(n?: number): string {
  if (n == null) return '';
  return n.toFixed(2);
}

function formatPeriodLabel(start: string, end: string): string {
  const s = new Date(start).toLocaleDateString();
  const e = new Date(end).toLocaleDateString();
  return `${s} – ${e}`;
}

function periodSlug(start: string, end: string): string {
  const toSlug = (iso: string) => {
    const d = new Date(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  return `${toSlug(start)}_to_${toSlug(end)}`;
}

export function buildPaymentPerformanceHtml(input: PaymentPerformanceExportInput): string {
  const periodLabel = formatPeriodLabel(input.periodStart, input.periodEnd);
  const generatedAt = new Date().toLocaleString();
  const global = input.global;

  const tableRows = input.rows
    .map((r) => {
      const isGw = r.level === 'gateway';
      const label = isGw
        ? (r.key.payment_gateway ?? '(unknown)')
        : (r.key.payment_method ?? '(unknown)');
      const rowClass = isGw ? 'gateway' : 'method';
      const labelCell = isGw
        ? `<td class="pg">${escapeHtml(label)}</td>`
        : `<td class="pm">${escapeHtml(label)}</td>`;

      return `<tr class="${rowClass}">
${labelCell}
<td class="num cancelled">${fmtCount(r.counts.cancelled)}</td>
<td class="num failed">${fmtCount(r.counts.failed)}</td>
<td class="num refund">${fmtCount(r.counts.fullRefund)}</td>
<td class="num refund">${fmtCount(r.counts.partialRefund)}</td>
<td class="num success">${fmtCount(r.counts.success)}</td>
<td class="num">${r.total.toLocaleString()}</td>
<td class="num rate">${fmtPct(r.rates.successRate)}</td>
<td class="num rate">${fmtPct(r.rates.refundRate)}</td>
<td class="num rate">${fmtPct(r.rates.cancellationRate)}</td>
<td class="num vol">${fmtVol(r.volume.overall)}</td>
<td class="num vol">${fmtVol(r.volume.success)}</td>
</tr>`;
    })
    .join('\n');

  const globalLine = global
    ? `<p><strong>Global rows:</strong> ${global.all.toLocaleString()} (${global.named.toLocaleString()} in named buckets)</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payment Performance — ${escapeHtml(periodLabel)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      margin: 0;
      padding: 1.5rem 2rem 2rem;
      color: #0f172a;
      background: #f8fafc;
      line-height: 1.45;
    }
    h1 { font-size: 1.35rem; margin: 0 0 0.35rem; color: #312e81; }
    .meta { font-size: 0.875rem; color: #475569; margin-bottom: 1.25rem; }
    .meta p { margin: 0.2rem 0; }
    .headline { font-size: 1rem; margin: 0.5rem 0 0; }
    .headline strong { color: #047857; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.75rem;
      background: #fff;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
      border-radius: 8px;
      overflow: hidden;
    }
    thead th {
      text-align: right;
      padding: 0.55rem 0.65rem;
      background: linear-gradient(90deg, #e0e7ff, #ede9fe, #fae8ff);
      font-size: 0.65rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #334155;
      border-bottom: 1px solid #c7d2fe;
    }
    thead th:first-child { text-align: left; }
    tbody td {
      padding: 0.4rem 0.65rem;
      border-top: 1px solid #e2e8f0;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    tbody td:first-child { text-align: left; }
    tr.gateway td {
      background: linear-gradient(90deg, #e0e7ff, #ede9fe);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      border-top-color: #a5b4fc;
    }
    tr.method td.pm { padding-left: 1.75rem; color: #475569; }
    td.cancelled, td.failed { color: #be123c; }
    td.refund { color: #b45309; }
    td.success { color: #047857; }
    td.vol { color: #6d28d9; }
    .footer {
      margin-top: 1rem;
      font-size: 0.7rem;
      color: #64748b;
    }
    @media print {
      body { background: #fff; padding: 0.5rem; }
      table { box-shadow: none; }
    }
  </style>
</head>
<body>
  <h1>Payment Performance — by Gateway × Method</h1>
  <div class="meta">
    <p><strong>Period:</strong> ${escapeHtml(periodLabel)}</p>
    ${globalLine}
    <p class="headline"><strong>Headline success rate:</strong> ${input.headlineSuccessRate.toFixed(2)}%</p>
    <p><strong>Generated:</strong> ${escapeHtml(generatedAt)}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th>PG &amp; PM</th>
        <th>Cancelled</th>
        <th>Failed</th>
        <th>Full Refund</th>
        <th>Partial Refund</th>
        <th>Success</th>
        <th>Grand Total</th>
        <th>Success Rate</th>
        <th>Refund Rate</th>
        <th>Cancellation Rate</th>
        <th>Volume — Overall</th>
        <th>Volume — Success</th>
      </tr>
    </thead>
    <tbody>
${tableRows}
    </tbody>
  </table>
  <p class="footer">PaymentsxAnalytics — complete payment performance export (${input.rows.length} rows)</p>
</body>
</html>`;
}

export function downloadPaymentPerformanceHtml(input: PaymentPerformanceExportInput): void {
  const html = buildPaymentPerformanceHtml(input);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `payment-performance_${periodSlug(input.periodStart, input.periodEnd)}.html`;
  anchor.click();
  URL.revokeObjectURL(url);
}
