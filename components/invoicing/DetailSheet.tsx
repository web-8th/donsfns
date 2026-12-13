'use client';

import { useEffect, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';

import { PanelModeProvider } from '@/components/invoicing/PanelNav';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';

// Matches the sheet's slide-out duration, so it animates away before the URL changes
const CLOSE_MS = 300;

/**
 * A quote or invoice opened from a list or the activity feed, shown in a side panel
 * over the page. The URL is the detail page's own, so Back closes the panel and a
 * refresh opens the full page.
 */
export function DetailSheet({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(true);

  // Reload the page under the panel once it closes: anything saved, sent or deleted in
  // the panel then shows in the list
  useEffect(() => () => router.refresh(), [router]);

  function close() {
    setOpen(false);
    setTimeout(() => router.back(), CLOSE_MS);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      {/* Own close button in the header: the built-in one sits under the sticky header */}
      <SheetContent
        showCloseButton={false}
        className='w-full gap-0 overflow-y-auto sm:max-w-4xl'
      >
        <SheetHeader
          className='sticky top-0 z-10 flex-row items-center gap-2 border-b
            bg-background/95 py-3 backdrop-blur'
        >
          <SheetTitle className='sr-only'>{title}</SheetTitle>
          <SheetDescription className='sr-only'>{title} details</SheetDescription>
          <SheetClose asChild>
            <Button variant='outline' size='sm'>
              <X />
              Close
            </Button>
          </SheetClose>
          <Button variant='outline' size='sm' asChild>
            {/* A plain link on purpose: next/link would be intercepted and reopen this
                panel, but this one loads the full page */}
            <a href={pathname}>
              <Maximize2 />
              Open full page
            </a>
          </Button>
        </SheetHeader>
        <div className='p-4 sm:p-6'>
          <PanelModeProvider mode='panel'>{children}</PanelModeProvider>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Shown in the panel while a quote or invoice loads. */
export function DetailSheetLoading() {
  return (
    <div className='space-y-6'>
      <Skeleton className='h-8 w-48' />
      <div className='grid gap-6 sm:grid-cols-2'>
        <Skeleton className='h-32' />
        <Skeleton className='h-32' />
      </div>
      <Skeleton className='h-48' />
      <Skeleton className='h-24' />
    </div>
  );
}
