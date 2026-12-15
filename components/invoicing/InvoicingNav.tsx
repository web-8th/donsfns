'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const links = [
  { href: '/invoicing/activity', label: 'Activity' },
  { href: '/invoicing/quotes', label: 'Quotes' },
  { href: '/invoicing/invoices', label: 'Invoices' },
  { href: '/invoicing/clients', label: 'Clients' },
  { href: '/invoicing/suppliers', label: 'Suppliers' },
  { href: '/invoicing/settings', label: 'Settings' },
];

export function InvoicingNav({ unread = 0 }: { unread?: number }) {
  const path = usePathname();
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    // On narrow screens the tabs scroll sideways: keep the active one in view
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [path]);

  return (
    <nav
      ref={navRef}
      className='mb-6 flex snap-x gap-1 overflow-x-auto overscroll-x-contain border-b pb-0
        [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
    >
      {links.map(({ href, label }) => {
        const active = path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              `relative shrink-0 snap-start whitespace-nowrap px-4 py-2 text-sm
              font-medium transition-colors`,
              active
                ? `text-foreground after:absolute after:bottom-0 after:left-0
                  after:right-0 after:h-0.5 after:bg-foreground`
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {label}
            {href === '/invoicing/activity' && unread > 0 && (
              <Badge className='ml-1.5 h-5 min-w-5 px-1.5'>{unread}</Badge>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
