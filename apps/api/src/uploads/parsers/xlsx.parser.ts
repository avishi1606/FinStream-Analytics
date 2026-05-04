import { Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import type { FileParser, ParseResult } from './file-parser.interface';

@Injectable()
export class XlsxParser implements FileParser {
  supports(mimeType: string, filename: string) {
    return (
      mimeType.includes('spreadsheet') ||
      mimeType.includes('excel') ||
      filename.toLowerCase().endsWith('.xlsx') ||
      filename.toLowerCase().endsWith('.xls')
    );
  }

  async parse(buffer: Buffer): Promise<ParseResult> {
    // cellDates: true makes XLSX hand back JS Date objects for date-typed cells
    // instead of Excel serial numbers (e.g. 45382), which downstream `parseDateLoose`
    // would otherwise misinterpret as ms-since-epoch (yielding 1970-01-01).
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (!sheet) {
      return { rows: [], errors: ['No sheet found'], normalizedHeaders: [] };
    }
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: null,
      raw: true, // keep dates as Date objects (raw=false would format them to strings)
    });
    const headers = rows[0] ? Object.keys(rows[0]) : [];
    return {
      rows,
      errors: [],
      normalizedHeaders: headers.map((h) => String(h).trim().toLowerCase()),
    };
  }
}
