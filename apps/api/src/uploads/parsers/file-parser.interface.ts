export type ParseResult = {
  rows: Record<string, unknown>[];
  errors: string[];
  normalizedHeaders: string[];
};

export interface FileParser {
  supports(mimeType: string, filename: string): boolean;
  parse(buffer: Buffer, filename: string): Promise<ParseResult>;
}
