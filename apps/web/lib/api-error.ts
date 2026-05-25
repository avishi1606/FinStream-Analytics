import axios from 'axios';

export function formatApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ERR_NETWORK' || !error.response) {
      return (
        'Cannot reach the API at ' +
        (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4200/api') +
        '. Start it with: pnpm --filter @paymentsx/api dev (and docker compose up -d postgres redis).'
      );
    }
    const data = error.response.data as { message?: string | string[] } | undefined;
    if (data?.message) {
      return Array.isArray(data.message) ? data.message.join(', ') : data.message;
    }
    return `API error ${error.response.status}: ${error.response.statusText}`;
  }
  if (error instanceof Error) return error.message;
  return 'Unknown error';
}
