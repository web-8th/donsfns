import type { LineItem, ListDrafts } from '@/types/database';
import { computeTotals } from '@/lib/invoicing/shared';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

export type DraftKind = 'quote' | 'invoice' | 'client' | 'supplier';

/** The signed-in user's autosaved drafts of one kind, for showing on its list page. */
export async function listDrafts<V>(kind: DraftKind): Promise<ListDrafts<V>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { newDraft: null, editedIds: [] };

  const { data } = await createAdminClient()
    .from('form_drafts')
    .select('key, data, updated_at')
    .eq('user_id', user.id)
    .like('key', `${kind}:%`);
  const rows = data ?? [];
  const newKey = `${kind}:new`;
  const n = rows.find((r) => r.key === newKey);
  return {
    newDraft: n ? { updated_at: n.updated_at, values: n.data?.values ?? {} } : null,
    editedIds: rows
      .filter((r) => r.key !== newKey)
      .map((r) => r.key.slice(kind.length + 1)),
  };
}

export interface DocDraftValues {
  client_id: string;
  issue_date: string;
  tax_rate: number;
  gst_exempt: boolean;
  line_items: Pick<LineItem, 'amount'>[];
}

/** Total of a quote or invoice draft, the way the form computes it on save. */
export function docDraftTotal(v: Partial<DocDraftValues>) {
  const taxRate = v.gst_exempt ? 0 : (Number(v.tax_rate) || 0) / 100;
  return computeTotals(v.line_items ?? [], taxRate).total;
}
