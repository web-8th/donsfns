import { QuoteDetail } from '@/components/invoicing/QuoteDetail';

export default async function QuoteSheetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <QuoteDetail id={id} />;
}
