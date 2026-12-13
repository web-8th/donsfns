'use client';

import { useTransition } from 'react';
import { CheckCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';

export function MarkActivityReadButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant='outline'
      size='sm'
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          await fetch('/api/invoicing/activity', { method: 'POST' });
          router.refresh();
        })
      }
    >
      <CheckCheck />
      Mark all read
    </Button>
  );
}
