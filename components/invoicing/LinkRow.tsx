'use client';

import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';

import { TableRow } from '@/components/ui/table';

/** A table row that opens `href` when clicked anywhere outside its own links and buttons. */
export function LinkRow({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();

  function open(e: MouseEvent<HTMLTableRowElement>) {
    const target = e.target as HTMLElement;
    // Menus render in a portal but their clicks still bubble here through React
    if (!e.currentTarget.contains(target)) return;
    if (target.closest('a, button, [role="menuitem"]')) return;
    router.push(href);
  }

  return (
    <TableRow className='cursor-pointer' onClick={open}>
      {children}
    </TableRow>
  );
}
