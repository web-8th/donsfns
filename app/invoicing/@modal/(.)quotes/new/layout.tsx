import { DetailSheet } from '@/components/invoicing/DetailSheet';

export default function NewQuoteSheetLayout({ children }: { children: React.ReactNode }) {
  return <DetailSheet title='New quote'>{children}</DetailSheet>;
}
