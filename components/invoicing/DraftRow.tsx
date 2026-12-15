'use client';

import { formatDistanceToNow } from 'date-fns';
import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition, type ReactNode } from 'react';

import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { TableCell, TableRow } from '@/components/ui/table';
import { Text } from '@/components/Text';

/** Marks an item with an autosaved draft. `changes`: an existing item with edits. */
export function DraftBadge({
  changes = false,
  className,
}: {
  changes?: boolean;
  className?: string;
}) {
  return (
    <Badge
      variant='outline'
      className={cn(
        'border-dashed font-mono',
        changes &&
          `border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800/60
          dark:bg-amber-950/30 dark:text-amber-400`,
        className
      )}
    >
      {changes ? 'unsaved changes' : 'unsaved draft'}
    </Badge>
  );
}

/** Edited after the last send: the client has an outdated copy. */
export function NeedsResendBadge() {
  return (
    <Badge
      variant='outline'
      className='border-amber-300 bg-amber-50 font-mono text-amber-700
        dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-400'
    >
      needs resend
    </Badge>
  );
}

interface Props {
  draftKey: string;
  updatedAt: string;
  // Where to resume: a form page, or a callback that opens a dialog
  href?: string;
  onResume?: () => void;
  // The row's cells, before the actions cell
  children: ReactNode;
}

/** A list row for an unsaved draft of a new item: resume it or throw it away. */
export function DraftRow({ draftKey, updatedAt, href, onResume, children }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const resume = () => (href ? router.push(href) : onResume?.());

  function discard() {
    startTransition(async () => {
      const res = await fetch(
        `/api/invoicing/drafts?key=${encodeURIComponent(draftKey)}`,
        { method: 'DELETE' }
      );
      const result = await res.json();
      if (result.error) {
        toast.error('Something went wrong. Please try again or refresh.');
        return;
      }
      router.refresh();
      toast.success('Draft discarded.');
    });
  }

  return (
    <TableRow className='cursor-pointer bg-muted/40' onClick={resume}>
      {children}
      <TableCell className='text-right'>
        <div
          className='inline-flex items-center gap-1'
          onClick={(e) => e.stopPropagation()}
        >
          <Text size='xs' variant='muted' className='mr-1 hidden lg:block'>
            {formatDistanceToNow(new Date(updatedAt), { addSuffix: true })}
          </Text>
          {href ? (
            <Button size='sm' variant='outline' asChild>
              <Link href={href}>Resume</Link>
            </Button>
          ) : (
            <Button size='sm' variant='outline' onClick={resume}>
              Resume
            </Button>
          )}
          <Button
            size='icon'
            variant='outline'
            className='h-8 w-8 text-destructive hover:bg-destructive/10
              hover:text-destructive'
            aria-label='Discard draft'
            disabled={isPending}
            onClick={discard}
          >
            {isPending ? <Spinner /> : <Trash2 className='h-4 w-4' />}
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}
