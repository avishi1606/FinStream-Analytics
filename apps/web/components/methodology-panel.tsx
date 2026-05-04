import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type Version = {
  version: number;
  formula?: string | null;
  calculationLogic?: string | null;
  notes?: string | null;
};

type MethodologyPanelProps = {
  title: string;
  description?: string | null;
  rationale?: string | null;
  currentVersion?: Version | null;
};

export function MethodologyPanel({
  title,
  description,
  rationale,
  currentVersion,
}: MethodologyPanelProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>{title}</CardTitle>
          {currentVersion && <Badge variant="secondary">v{currentVersion.version}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {description && (
          <div>
            <div className="font-medium text-muted-foreground mb-1">What it measures</div>
            <p>{description}</p>
          </div>
        )}
        {rationale && (
          <div>
            <div className="font-medium text-muted-foreground mb-1">Why it matters</div>
            <p>{rationale}</p>
          </div>
        )}
        {currentVersion?.formula && (
          <div>
            <div className="font-medium text-muted-foreground mb-1">Formula</div>
            <pre className="rounded bg-muted px-3 py-2 text-xs whitespace-pre-wrap">
              {currentVersion.formula}
            </pre>
          </div>
        )}
        {currentVersion?.calculationLogic && (
          <div>
            <div className="font-medium text-muted-foreground mb-1">How it&apos;s calculated</div>
            <p className="whitespace-pre-wrap">{currentVersion.calculationLogic}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
