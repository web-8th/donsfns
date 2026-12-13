import { EditInvoice } from '@/components/invoicing/EditInvoice';

export default async function EditInvoiceSheetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditInvoice id={id} />;
}
