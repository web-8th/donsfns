import { SettingsForm } from '@/components/invoicing/SettingsForm';
import { getSettings } from '@/lib/invoicing/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function SettingsPage() {
  return <SettingsForm settings={await getSettings(createAdminClient())} />;
}
