import { Injectable } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import type { FileParser, ParseResult } from './file-parser.interface';
import { dedupeHeaderNames } from './header.util';

@Injectable()
export class CsvParser implements FileParser {
  supports(mimeType: string, filename: string) {
    return mimeType.includes('csv') || filename.toLowerCase().endsWith('.csv');
  }

  async parse(buffer: Buffer, _filename: string): Promise<ParseResult> {
    const text = buffer.toString('utf-8');
    const records = parse(text, {
      columns: (header: string[]) => dedupeHeaderNames(header),
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, unknown>[];
    const headers = records[0] ? Object.keys(records[0]) : [];
    return {
      rows: records,
      errors: [],
      normalizedHeaders: headers.map((h) => h.trim().toLowerCase()),
    };
  }
}
