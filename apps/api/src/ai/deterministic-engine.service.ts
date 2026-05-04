import { Injectable } from '@nestjs/common';
import type { AiStructuredInsight } from '@paymentsx/shared';
import type { BreakdownEntry, DataSnapshot } from './data-aggregator.service';

type Dimension = 'gateway' | 'method' | 'gateway_method' | 'country' | 'product' | 'status' | 'user_type' | 'reason';

type DeterministicAnswer = AiStructuredInsight & { matched: boolean };

const DIM_PATTERNS: Array<{ dim: Dimension; rx: RegExp }> = [
  { dim: 'gateway_method', rx: /\b(payment\s+gateway\s+(and|&|x|by)\s+(payment\s+)?method|gateway\s*[\/x]\s*method|gateway[+ ]method)\b/i },
  { dim: 'gateway', rx: /\b(payment\s+)?gateway(s)?\b|\bpsp\b/i },
  { dim: 'method', rx: /\b(payment\s+)?method(s)?\b|\bpayment\s+mode\b|\bmop\b/i },
  { dim: 'country', rx: /\bcountr(y|ies)\b|\bregion(s)?\b|\bgeo(graph)?\b/i },
  { dim: 'product', rx: /\bproduct(\s*type(s)?)?\b/i },
  { dim: 'status', rx: /\b(order\s+)?status(es)?\b/i },
  { dim: 'user_type', rx: /\b(user|customer)\s+type|\bnew\s+(user|customer)|\brepeat\s+(user|customer)\b/i },
  { dim: 'reason', rx: /\b(cancel(lation)?|failure)\s+reason(s)?\b|\bwhy\s+.*\b(cancel|fail)/i },
];

const INTENTS = {
  topByOrders: /\b(most|highest|max(imum)?|top|largest|biggest)\b.*\b(order|transaction|volume|received)\b|\b(received|had|got)\s+(the\s+)?most\b|\bwhich\s+.*\b(received|had|gets)\s+(the\s+)?most\b/i,
  bottomByOrders: /\b(least|fewest|lowest|smallest)\b.*\b(order|transaction)\b/i,
  topBySuccess: /\b(highest|best|top)\b.*\b(success|conversion|approval|acceptance)\b/i,
  bottomBySuccess: /\b(lowest|worst|bottom)\b.*\b(success|conversion|approval|acceptance)\b/i,
  successRate: /\b(success|conversion|approval|acceptance)\s+rate\b|\bhow\s+(many|much)\s+.*\bsuccess(ful)?\b/i,
  count: /\bhow\s+many\b|\btotal\b|\bcount\b|\bnumber\s+of\b/i,
  breakdown: /\bbreak\s*down\b|\bdistribution\b|\bsplit\s+by\b|\bgroup\s+by\b|\bshow\s+me\s+(the|all)?\s*(payment\s+)?\w+/i,
  summary: /\b(summary|summari[sz]e|brief|overview|tldr|recap)\b/i,
  cancellations: /\bwhy\s+(are|were)\s+.*(cancel|fail)|\bcancel(lation)?\s+reasons?\b|\btop\s+failures?\b|\bfailure\s+reasons?\b/i,
  trend: /\btrend\b|\bover\s+time\b|\bday[\s-]over[\s-]day\b|\bdod\b|\bweek[\s-]over[\s-]week\b|\bwow\b/i,
};

function detectDimension(q: string): Dimension | null {
  for (const { dim, rx } of DIM_PATTERNS) {
    if (rx.test(q)) return dim;
  }
  return null;
}

function pickBreakdown(snapshot: DataSnapshot, dim: Dimension): BreakdownEntry[] {
  switch (dim) {
    case 'gateway':        return snapshot.byPaymentGateway;
    case 'method':         return snapshot.byPaymentMethod;
    case 'gateway_method': return snapshot.byGatewayMethod;
    case 'country':        return snapshot.byCountry;
    case 'product':        return snapshot.byProductType;
    case 'status':         return snapshot.byOrderStatus;
    case 'user_type':      return snapshot.byUserType;
    case 'reason':         return snapshot.topCancellationReasons;
  }
}

function dimLabel(dim: Dimension): string {
  switch (dim) {
    case 'gateway':        return 'payment gateway';
    case 'method':         return 'payment method';
    case 'gateway_method': return 'gateway × payment method';
    case 'country':        return 'order country';
    case 'product':        return 'product type';
    case 'status':         return 'order status';
    case 'user_type':      return 'user type';
    case 'reason':         return 'cancellation reason';
  }
}

function fmtPct(n: number) {
  return `${n.toFixed(2)}%`;
}

function fmtPeriod(snapshot: DataSnapshot) {
  if (!snapshot.periodStart && !snapshot.periodEnd) return 'all available data';
  const start = snapshot.periodStart ? snapshot.periodStart.slice(0, 10) : '…';
  const end = snapshot.periodEnd ? snapshot.periodEnd.slice(0, 10) : '…';
  return start === end ? start : `${start} → ${end}`;
}

function bullets(rows: BreakdownEntry[], n = 5, mode: 'orders' | 'success' = 'orders'): string[] {
  return rows.slice(0, n).map((r) => {
    if (mode === 'success') {
      return `${r.key}: ${fmtPct(r.successRatePct)} success on ${r.total.toLocaleString()} orders`;
    }
    return `${r.key}: ${r.total.toLocaleString()} orders (${fmtPct(r.sharePct)} of total, ${fmtPct(r.successRatePct)} success)`;
  });
}

@Injectable()
export class DeterministicEngineService {
  /**
   * Tries to answer the user's question deterministically from the snapshot.
   * Returns { matched: true, ...insight } if a pattern matched, else { matched: false }.
   */
  answer(question: string, snapshot: DataSnapshot): DeterministicAnswer {
    const q = question.trim();
    if (!q) return { matched: false, summary: '' };

    if (snapshot.totalRows === 0) {
      return {
        matched: true,
        summary: `No ingested rows found for ${fmtPeriod(snapshot)}${snapshot.dataSourceName ? ` from ${snapshot.dataSourceName}` : ''}. Upload data on the Uploads page or widen the period.`,
        confidence: 0.99,
        followUps: ['Upload the latest Metabase order_details export', 'Reprocess an existing upload'],
      };
    }

    const dim = detectDimension(q);
    const periodLabel = fmtPeriod(snapshot);
    const sourceLabel = snapshot.dataSourceName ? ` (${snapshot.dataSourceName})` : '';

    if (INTENTS.summary.test(q) && !dim) {
      return this.summary(snapshot);
    }

    if (INTENTS.successRate.test(q) && !INTENTS.topBySuccess.test(q) && !INTENTS.bottomBySuccess.test(q) && !dim) {
      return {
        matched: true,
        summary: `Overall order success rate for ${periodLabel}${sourceLabel} is ${fmtPct(snapshot.overallSuccessRatePct)} — ${snapshot.totalSuccess.toLocaleString()} successful out of ${snapshot.totalRows.toLocaleString()} received orders.`,
        keyTrend: snapshot.perDay.length > 1 ? this.trendBlurb(snapshot) : undefined,
        confidence: 0.95,
        followUps: [
          'Which payment gateway has the highest success rate?',
          'Show me the breakdown by payment method',
          'Top cancellation reasons',
        ],
      };
    }

    if (INTENTS.cancellations.test(q) || dim === 'reason') {
      const top = snapshot.topCancellationReasons;
      if (top.length === 0) {
        return {
          matched: true,
          summary: `No cancellation reasons recorded in ${periodLabel}.`,
          confidence: 0.9,
        };
      }
      return {
        matched: true,
        summary: `Top cancellation / failure reasons for ${periodLabel}${sourceLabel}:`,
        keyTrend: top
          .slice(0, 5)
          .map((r) => `${r.key} — ${r.total.toLocaleString()} (${fmtPct(r.sharePct)} of cancelled+failed orders)`)
          .join('; '),
        anomalies: top.slice(0, 5).map((r) => `${r.key}: ${r.total} cases`),
        confidence: 0.92,
        followUps: ['Show me the breakdown by payment gateway', 'Which payment method has the highest success rate?'],
      };
    }

    if (INTENTS.trend.test(q)) {
      if (snapshot.perDay.length < 2) {
        return {
          matched: true,
          summary: `Only one day of data available (${snapshot.perDay[0]?.date ?? periodLabel}). Upload more historical exports to enable trend comparison.`,
          confidence: 0.95,
          followUps: ['Upload another day of order_details', 'Reprocess existing uploads'],
        };
      }
      return {
        matched: true,
        summary: `Day-over-day order volume and success rate for ${periodLabel}${sourceLabel}:`,
        keyTrend: snapshot.perDay
          .map((d) => `${d.date}: ${d.total.toLocaleString()} orders, ${fmtPct(d.successRatePct)} success`)
          .join('; '),
        confidence: 0.93,
        followUps: ['Which gateway is driving the change?', 'Compare success rate by payment method'],
      };
    }

    if (dim) {
      const rows = pickBreakdown(snapshot, dim);
      if (rows.length === 0) {
        return { matched: true, summary: `No data in ${dimLabel(dim)} for ${periodLabel}.`, confidence: 0.9 };
      }

      if (INTENTS.topBySuccess.test(q)) {
        const sorted = [...rows].sort((a, b) => b.successRatePct - a.successRatePct);
        const winner = sorted[0];
        return {
          matched: true,
          summary: `Highest success rate by ${dimLabel(dim)} for ${periodLabel}${sourceLabel}: ${winner.key} at ${fmtPct(winner.successRatePct)} on ${winner.total.toLocaleString()} orders.`,
          keyTrend: bullets(sorted, 5, 'success').join('; '),
          confidence: 0.95,
          followUps: ['Which had the lowest success rate?', `Show me the volume distribution by ${dimLabel(dim)}`],
        };
      }

      if (INTENTS.bottomBySuccess.test(q)) {
        const sorted = [...rows].filter((r) => r.total > 0).sort((a, b) => a.successRatePct - b.successRatePct);
        const loser = sorted[0];
        return {
          matched: true,
          summary: `Lowest success rate by ${dimLabel(dim)} for ${periodLabel}${sourceLabel}: ${loser.key} at ${fmtPct(loser.successRatePct)} on ${loser.total.toLocaleString()} orders.`,
          keyTrend: bullets(sorted, 5, 'success').join('; '),
          confidence: 0.95,
          followUps: ['Why are these failing?', 'Show me cancellation reasons'],
        };
      }

      if (INTENTS.bottomByOrders.test(q)) {
        const sorted = [...rows].sort((a, b) => a.total - b.total);
        const loser = sorted[0];
        return {
          matched: true,
          summary: `Fewest orders by ${dimLabel(dim)} for ${periodLabel}${sourceLabel}: ${loser.key} with ${loser.total.toLocaleString()} orders (${fmtPct(loser.sharePct)} of total).`,
          keyTrend: bullets(sorted, 5).join('; '),
          confidence: 0.95,
        };
      }

      if (INTENTS.topByOrders.test(q) || INTENTS.breakdown.test(q) || INTENTS.count.test(q)) {
        const winner = rows[0];
        return {
          matched: true,
          summary:
            INTENTS.topByOrders.test(q) || INTENTS.count.test(q)
              ? `Top ${dimLabel(dim)} by orders for ${periodLabel}${sourceLabel}: ${winner.key} with ${winner.total.toLocaleString()} orders (${fmtPct(winner.sharePct)} of total, ${fmtPct(winner.successRatePct)} success rate).`
              : `Distribution by ${dimLabel(dim)} for ${periodLabel}${sourceLabel}:`,
          keyTrend: bullets(rows, 7).join('; '),
          confidence: 0.95,
          followUps: [
            `Which ${dimLabel(dim)} has the highest success rate?`,
            `Which ${dimLabel(dim)} has the lowest success rate?`,
          ],
        };
      }

      return {
        matched: true,
        summary: `Breakdown by ${dimLabel(dim)} for ${periodLabel}${sourceLabel}:`,
        keyTrend: bullets(rows, 7).join('; '),
        confidence: 0.85,
        followUps: [
          `Which ${dimLabel(dim)} received the most orders?`,
          `Which ${dimLabel(dim)} has the highest success rate?`,
        ],
      };
    }

    if (INTENTS.count.test(q)) {
      return {
        matched: true,
        summary: `${snapshot.totalRows.toLocaleString()} orders received for ${periodLabel}${sourceLabel}, of which ${snapshot.totalSuccess.toLocaleString()} (${fmtPct(snapshot.overallSuccessRatePct)}) were successful.`,
        confidence: 0.95,
        followUps: ['Show me the breakdown by payment gateway', 'What is the overall success rate?'],
      };
    }

    return { matched: false, summary: '' };
  }

  /** Returned when no pattern matches and Groq is unavailable — list what we CAN answer. */
  fallbackHelp(snapshot: DataSnapshot, reason: string): AiStructuredInsight {
    const periodLabel = fmtPeriod(snapshot);
    const examples = [
      'Which payment gateway received the most orders?',
      'Which payment method has the highest success rate?',
      'Breakdown by payment method',
      'Top cancellation reasons',
      'Summary',
      'Day-over-day trend',
    ];
    return {
      summary:
        `I can answer common questions deterministically from your ingested data, but I couldn't recognise this one — and the LLM fallback is unavailable (${reason}). ` +
        `For ${periodLabel}, ${snapshot.totalRows.toLocaleString()} orders were received with ${fmtPct(snapshot.overallSuccessRatePct)} overall success.`,
      keyTrend: 'Try one of the suggested questions, or set GROQ_API_KEY on the API to enable free-form answers.',
      confidence: 0.4,
      followUps: examples,
    };
  }

  private summary(snapshot: DataSnapshot): DeterministicAnswer {
    const periodLabel = fmtPeriod(snapshot);
    const topGateway = snapshot.byPaymentGateway[0];
    const topMethod = snapshot.byPaymentMethod[0];
    const topReason = snapshot.topCancellationReasons[0];
    const bestGateway = [...snapshot.byPaymentGateway]
      .filter((g) => g.total >= 30)
      .sort((a, b) => b.successRatePct - a.successRatePct)[0];
    const worstGateway = [...snapshot.byPaymentGateway]
      .filter((g) => g.total >= 30)
      .sort((a, b) => a.successRatePct - b.successRatePct)[0];

    const lines: string[] = [];
    if (topGateway) {
      lines.push(`Top gateway by volume: ${topGateway.key} (${topGateway.total.toLocaleString()} orders, ${fmtPct(topGateway.sharePct)} share, ${fmtPct(topGateway.successRatePct)} success).`);
    }
    if (topMethod) {
      lines.push(`Top method: ${topMethod.key} (${topMethod.total.toLocaleString()} orders, ${fmtPct(topMethod.successRatePct)} success).`);
    }
    if (bestGateway && worstGateway && bestGateway.key !== worstGateway.key) {
      lines.push(`Performance spread among gateways with ≥30 orders: ${worstGateway.key} ${fmtPct(worstGateway.successRatePct)} → ${bestGateway.key} ${fmtPct(bestGateway.successRatePct)}.`);
    }
    if (topReason) {
      lines.push(`Most common cancellation reason: ${topReason.key} (${topReason.total.toLocaleString()} cases).`);
    }

    return {
      matched: true,
      summary: `For ${periodLabel}${snapshot.dataSourceName ? ` from ${snapshot.dataSourceName}` : ''}: ${snapshot.totalRows.toLocaleString()} orders received, ${snapshot.totalSuccess.toLocaleString()} successful (${fmtPct(snapshot.overallSuccessRatePct)}).`,
      keyTrend: lines.join(' '),
      anomalies: worstGateway && worstGateway.successRatePct < 30 ? [`${worstGateway.key} success rate is below 30% (${fmtPct(worstGateway.successRatePct)})`] : [],
      actions: worstGateway && worstGateway.successRatePct < 30 ? [`Investigate ${worstGateway.key} routing or decline reasons`] : [],
      confidence: 0.95,
      followUps: [
        `Why is ${worstGateway?.key ?? 'the lowest gateway'} failing?`,
        'Show me the per-day trend',
        'Top cancellation reasons',
      ],
    };
  }

  private trendBlurb(snapshot: DataSnapshot): string {
    if (snapshot.perDay.length < 2) return '';
    const first = snapshot.perDay[0];
    const last = snapshot.perDay[snapshot.perDay.length - 1];
    const delta = last.successRatePct - first.successRatePct;
    const sign = delta >= 0 ? '+' : '';
    return `${first.date} ${fmtPct(first.successRatePct)} → ${last.date} ${fmtPct(last.successRatePct)} (${sign}${delta.toFixed(2)}pp)`;
  }
}
