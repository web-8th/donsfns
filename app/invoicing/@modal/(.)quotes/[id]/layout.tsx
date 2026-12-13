import { DetailSheet } from '@/components/invoicing/DetailSheet';

// The sheet lives in the layout so it stays open while the page below loads, and
// while moving between this document's view and its edit form
export default function QuoteSheetLayout({ children }: { children: React.ReactNode }) {
  return <DetailSheet title='Quote'>{children}</DetailSheet>;
}
