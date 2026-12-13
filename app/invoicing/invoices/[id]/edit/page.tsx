import { ChevronLeft } from 'lucide-react';

import { EditInvoice } from '@/components/invoicing/EditInvoice';
import { PanelLink, PanelModeProvider } from '@/components/invoicing/PanelNav';
import { Button } from '@/components/ui/button';

// Opened directly (a link, a refresh, a new tab). From inside the app the side panel
// in app/invoicing/@modal shows the same view over the list instead.
export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <PanelModeProvider mode='page'>
      <div className='space-y-4'>
        <Button variant='outline' size='sm' asChild className='mb-2 w-full lg:w-auto'>
          <PanelLink href={`/invoicing/invoices/${id}`}>
            <ChevronLeft />
            Back to Invoice
          </PanelLink>
        </Button>
        <EditInvoice id={id} />
      </div>
    </PanelModeProvider>
  );
}
