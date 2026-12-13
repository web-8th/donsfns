'use client';

import { createContext, useContext } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/**
 * Where a quote or invoice view is shown, which decides how its links navigate:
 * - 'panel': the side panel over a list. Moves stay in the panel and replace its
 *   history entry, so closing it (Back) always returns to the list.
 * - 'page': a full page, opened directly. Moves load full pages: a client-side move
 *   would be intercepted and open the panel over this page.
 * - null: a list. Moves open the panel (see app/invoicing/@modal).
 */
export type PanelMode = 'panel' | 'page' | null;

const PanelModeContext = createContext<PanelMode>(null);

export function PanelModeProvider({
  mode,
  children,
}: {
  mode: Exclude<PanelMode, null>;
  children: React.ReactNode;
}) {
  return <PanelModeContext.Provider value={mode}>{children}</PanelModeContext.Provider>;
}

export function usePanelMode() {
  return useContext(PanelModeContext);
}

/** Navigate to an invoicing page the way the current view should. */
export function usePanelNav() {
  const router = useRouter();
  const mode = usePanelMode();
  return {
    mode,
    go(href: string) {
      if (mode === 'panel') router.replace(href);
      else if (mode === 'page') window.location.assign(href);
      else router.push(href);
    },
  };
}

/** A link to an invoicing page that navigates the way the current view should. */
export function PanelLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  const mode = usePanelMode();
  if (mode === 'page')
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  return (
    <Link href={href} replace={mode === 'panel'} className={className}>
      {children}
    </Link>
  );
}
