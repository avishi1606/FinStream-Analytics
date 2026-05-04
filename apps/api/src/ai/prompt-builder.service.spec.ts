import { describe, it, expect } from 'vitest';
import { PromptBuilderService } from './prompt-builder.service';

describe('PromptBuilderService.buildMessages', () => {
  it('produces a system + user pair with embedded context', () => {
    const svc = new PromptBuilderService({} as never);
    const ctx = {
      methodology: [{ metricKey: 'payment_acceptance_rate', title: 'Acceptance' }],
      dictionary: [{ columnName: 'status' }],
      recentMetrics: [{ value: 0.95 }],
    };
    const msgs = svc.buildMessages('Why did acceptance drop?', ctx);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe('system');
    expect(msgs[0].content).toMatch(/payment operations analyst/i);
    expect(msgs[1].role).toBe('user');
    expect(msgs[1].content).toContain('Why did acceptance drop?');
    expect(msgs[1].content).toContain('payment_acceptance_rate');
  });
});
