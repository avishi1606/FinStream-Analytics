import { describe, it, expect } from 'vitest';
import { CsvParser } from './csv.parser';
import { XlsxParser } from './xlsx.parser';
import { ParserRegistry } from './parser.registry';

describe('FileParser contract', () => {
  it('CsvParser parses header row and produces records', async () => {
    const parser = new CsvParser();
    const csv = 'transaction_id,amount\nT1,100\nT2,200\n';
    const result = await parser.parse(Buffer.from(csv), 'sample.csv');
    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({ transaction_id: 'T1', amount: '100' });
    expect(result.normalizedHeaders).toContain('transaction_id');
  });

  it('CsvParser supports() matches CSV mime types and extensions', () => {
    const p = new CsvParser();
    expect(p.supports('text/csv', 'a.csv')).toBe(true);
    expect(p.supports('application/octet-stream', 'a.csv')).toBe(true);
    expect(p.supports('application/json', 'a.json')).toBe(false);
  });

  it('ParserRegistry resolves CSV and XLSX', () => {
    const registry = new ParserRegistry(new CsvParser(), new XlsxParser());
    expect(registry.resolve('text/csv', 'a.csv')).toBeInstanceOf(CsvParser);
    expect(registry.resolve('application/vnd.ms-excel', 'a.xlsx')).toBeInstanceOf(XlsxParser);
    expect(registry.resolve('application/json', 'a.json')).toBeNull();
  });
});
