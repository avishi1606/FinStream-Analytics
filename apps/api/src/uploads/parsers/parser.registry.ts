import { Injectable } from '@nestjs/common';
import { CsvParser } from './csv.parser';
import { XlsxParser } from './xlsx.parser';
import type { FileParser } from './file-parser.interface';

@Injectable()
export class ParserRegistry {
  constructor(
    private readonly csv: CsvParser,
    private readonly xlsx: XlsxParser,
  ) {}

  private get parsers(): FileParser[] {
    return [this.csv, this.xlsx];
  }

  resolve(mimeType: string, filename: string): FileParser | null {
    return this.parsers.find((p) => p.supports(mimeType, filename)) ?? null;
  }
}
