import { DetailSheet } from '@/components/invoicing/DetailSheet';

export default function NewInvoiceSheetLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DetailSheet title='New invoice'>{children}</DetailSheet>;
}
