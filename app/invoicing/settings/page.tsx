import { SettingsForm } from '@/components/invoicing/SettingsForm';
import { getSettings } from '@/lib/invoicing/server';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function SettingsPage() {
  await requireUser();
  return <SettingsForm settings={await getSettings(createAdminClient())} />;
}
