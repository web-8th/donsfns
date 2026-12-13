import { EditQuote } from '@/components/invoicing/EditQuote';

export default async function EditQuoteSheetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditQuote id={id} />;
}
