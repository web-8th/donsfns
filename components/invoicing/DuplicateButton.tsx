'use client';

import { useTransition } from 'react';
import { CopyPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/hooks/use-toast';

/** Hook for both the detail-page button and the row menus. */
export function useDuplicate(kind: 'quote' | 'invoice', id: string, number: string) {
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
      toast.success(`Copied ${number} to a new draft.`);
      router.push(`/invoicing/${kind}s/${result.id}/edit`);
    });
  return { duplicate, isPending };
}

export function DuplicateButton({
  kind,
  id,
  number,
}: {
  kind: 'quote' | 'invoice';
  id: string;
  number: string;
}) {
  const { duplicate, isPending } = useDuplicate(kind, id, number);
  return (
    <Button variant='outline' disabled={isPending} onClick={duplicate}>
      {isPending ? <Spinner /> : <CopyPlus />}
      Duplicate
    </Button>
  );
}
