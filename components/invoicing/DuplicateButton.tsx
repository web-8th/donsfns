'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CopyPlus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/hooks/use-toast';

/**
 * Hook for both the detail-page button and the row menus. The copy is a new draft row
 * in the list; it isn't opened.
 */
export function useDuplicate(kind: 'quote' | 'invoice', id: string) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const duplicate = () =>
    startTransition(async () => {
      const res = await fetch(`/api/invoicing/${kind}s/${id}/duplicate`, {
        method: 'POST',
      });
      const result = await res.json();
      if (!res.ok || result.error) {
        toast.error('Could not duplicate. Please try again or refresh.');
        return;
      }
      toast.success('Duplicate created.');
      // Adds the new row to the list, including the one under the side panel
      router.refresh();
    });
  return { duplicate, isPending };
}

export function DuplicateButton({ kind, id }: { kind: 'quote' | 'invoice'; id: string }) {
  const { duplicate, isPending } = useDuplicate(kind, id);
  return (
    <Button variant='outline' disabled={isPending} onClick={duplicate}>
      {isPending ? <Spinner /> : <CopyPlus />}
      Duplicate
    </Button>
  );
}
