'use client';

import { format } from 'date-fns';
import { History } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/Text';

interface Props {
  restoredAt: string | null;
  savedAt: string | null;
  onDiscard: () => void;
}

/** Tells the user an autosaved draft was restored, or that their changes are kept. */
export function DraftNotice({ restoredAt, savedAt, onDiscard }: Props) {
  if (restoredAt) {
    return (
      <div
        className='flex flex-wrap items-center justify-between gap-2 rounded-md border
          bg-muted/50 px-3 py-2'
      >
        <Text size='sm' className='flex items-center gap-2'>
          <History className='size-4 shrink-0 text-muted-foreground' />
          Restored your unsaved draft from {format(new Date(restoredAt), 'MMM d, h:mm a')}
          .
        </Text>
        <Button type='button' size='sm' variant='destructive' onClick={onDiscard}>
          Discard draft
        </Button>
      </div>
    );
  }
  if (savedAt) {
    return (
      <Text size='xs' variant='muted'>
        Draft saved {format(new Date(savedAt), 'h:mm a')}
      </Text>
    );
  }
  return null;
}
