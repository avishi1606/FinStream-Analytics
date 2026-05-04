import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type DiffField = { left: unknown; right: unknown };
type Diff = Record<string, DiffField>;

export function VersionDiff({
  leftVersion,
  rightVersion,
  diff,
}: {
  leftVersion: number;
  rightVersion: number;
  diff: Diff;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Diff: v{leftVersion} → v{rightVersion}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {Object.entries(diff).map(([key, val]) => (
          <div key={key} className="rounded border p-3">
            <div className="font-medium text-muted-foreground mb-2">{key}</div>
            <div className="grid grid-cols-2 gap-4">
              <pre className="bg-destructive/10 rounded px-2 py-1 text-xs whitespace-pre-wrap">
                {JSON.stringify(val.left, null, 2)}
              </pre>
              <pre className="bg-emerald-500/10 rounded px-2 py-1 text-xs whitespace-pre-wrap">
                {JSON.stringify(val.right, null, 2)}
              </pre>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
