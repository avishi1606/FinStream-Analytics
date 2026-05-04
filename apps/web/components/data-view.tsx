import * as React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

type DataViewProps<T> = {
  isLoading: boolean;
  error: unknown;
  data: T | undefined | null;
  children: (data: T) => React.ReactNode;
  empty?: React.ReactNode;
  skeleton?: React.ReactNode;
};

export function DataView<T>({ isLoading, error, data, children, empty, skeleton }: DataViewProps<T>) {
  if (isLoading) {
    return (
      <>
        {skeleton ?? (
          <div className="space-y-3">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}
      </>
    );
  }
  if (error) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        Something went wrong. Please retry.
      </div>
    );
  }
  if (!data || (Array.isArray(data) && data.length === 0)) {
    return (
      <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
        {empty ?? 'No data yet.'}
      </div>
    );
  }
  return <>{children(data)}</>;
}
