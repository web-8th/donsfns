'use client';

import type { ReactNode } from 'react';

import { usePathname } from 'next/navigation';

// Admin pages are tools for Don, not marketing pages: they get no site footer
const ADMIN_PREFIXES = ['/invoicing', '/admin'];

/** Renders the site footer (passed as children) on public pages only. */
export function PublicFooter({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (ADMIN_PREFIXES.some((p) => pathname.startsWith(p))) return null;
  return children;
}
