import { ChevronLeft } from 'lucide-react';

import { NewInvoice } from '@/components/invoicing/NewInvoice';
import { PanelLink, PanelModeProvider } from '@/components/invoicing/PanelNav';
import { Button } from '@/components/ui/button';

// Opened directly (a link, a refresh, a new tab). From inside the app the side panel
// in app/invoicing/@modal shows the same view over the list instead.
export default function NewInvoicePage() {
  return (
    <PanelModeProvider mode='page'>
      <div className='space-y-4'>
        <Button variant='outline' size='sm' asChild className='mb-2 w-full lg:w-auto'>
          <PanelLink href='/invoicing/invoices'>
            <ChevronLeft />
            Back to Invoices
          </PanelLink>
        </Button>
        <NewInvoice />
      </div>
    </PanelModeProvider>
  );
}
