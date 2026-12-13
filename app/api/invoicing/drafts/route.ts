import { NextRequest, NextResponse } from 'next/server';

import type { Sketch } from '@/types/database';
import { signSketches } from '@/lib/invoicing/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Autosaved form drafts, one per signed-in user per form key

async function userId() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

const badKey = (key: unknown): key is never =>
  typeof key !== 'string' || !/^[a-z]+:[\w-]+$/.test(key);

export async function GET(request: NextRequest) {
  const uid = await userId();
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const key = request.nextUrl.searchParams.get('key');
  if (badKey(key)) return NextResponse.json({ error: 'Bad key' }, { status: 400 });

  const db = createAdminClient();
  const { data, error } = await db
    .from('form_drafts')
    .select('data, updated_at')
    .eq('user_id', uid)
    .eq('key', key)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ draft: null });

  // Quote drafts can hold sketches uploaded before the quote was saved: sign them
  const sketches: Sketch[] = data.data?.extra?.sketches ?? [];
  const previews = Object.fromEntries(
    (await signSketches(db, sketches)).map((s) => [s.path, s.url])
  );
  return NextResponse.json({ draft: data, previews });
}

export async function PUT(request: NextRequest) {
  const uid = await userId();
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { key, data } = await request.json();
  if (badKey(key) || data == null) {
    return NextResponse.json({ error: 'Bad draft' }, { status: 400 });
  }
  const updated_at = new Date().toISOString();
  const { error } = await createAdminClient()
    .from('form_drafts')
    .upsert({ user_id: uid, key, data, updated_at });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ updated_at });
}

export async function DELETE(request: NextRequest) {
  const uid = await userId();
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const key = request.nextUrl.searchParams.get('key');
  if (badKey(key)) return NextResponse.json({ error: 'Bad key' }, { status: 400 });
  const { error } = await createAdminClient()
    .from('form_drafts')
    .delete()
    .eq('user_id', uid)
    .eq('key', key);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({});
}
