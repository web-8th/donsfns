import { InvoiceDetail } from '@/components/invoicing/InvoiceDetail';

export default async function InvoiceSheetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvoiceDetail id={id} />;
}
