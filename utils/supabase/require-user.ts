import { redirect } from 'next/navigation';
import { cache } from 'react';

import { createClient } from '@/utils/supabase/server';

/**
 * Sends logged-out visitors home. Call it first in every page or server component that
 * reads with the admin client: a layout check alone doesn't stop the page from
 * rendering, and its data then ships in the redirect's body.
 */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/');
  return user;
});
