'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

/**
 * An activity item: opens its quote or invoice in the side panel and marks the item
 * read. Prefetch is off so items scrolled past aren't loaded for nothing.
 */
export function ActivityLink({
  id,
  href,
  unread,
  className,
  children,
}: {
  id: string;
  href: string;
  unread: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();

  async function markRead() {
    if (!unread) return;
    const res = await fetch(`/api/invoicing/activity/${id}`, { method: 'POST' });
    // Updates the unread dot and the count in the invoicing nav
    if (res.ok) router.refresh();
  }

  return (
    <Link href={href} prefetch={false} onClick={markRead} className={className}>
      {children}
    </Link>
  );
}
