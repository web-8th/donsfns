import type { Quote } from '@/types/database';
import { Badge } from '@/components/ui/badge';

const variant = {
  draft: 'secondary',
  sent: 'outline',
  changes_requested: 'outline',
  accepted: 'default',
  declined: 'destructive',
  cancelled: 'destructive',
} as const;

export function QuoteStatusBadge({ status }: { status: Quote['status'] }) {
  return (
    <Badge className='font-mono' variant={variant[status]}>
      status: {status.replace('_', ' ')}
    </Badge>
  );
}
