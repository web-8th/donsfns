'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import type { BusinessSettings } from '@/types/database';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';

export function SettingsForm({ settings }: { settings: BusinessSettings }) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const initial = {
    gst_number: settings.gst_number ?? '',
    etransfer_email: settings.etransfer_email ?? '',
    phone: settings.phone ?? '',
    email: settings.email ?? '',
    notify_email: settings.notify_email,
  };
  const [v, setV] = useState(initial);
  // Last saved values: Save stays disabled until a field differs from them
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const changed = (Object.keys(v) as (keyof typeof v)[]).some((k) => v[k] !== saved[k]);

  const field = (
    key: 'gst_number' | 'etransfer_email' | 'phone' | 'email',
    label: string,
    hint?: string,
    type = 'text'
  ) => (
    <div className='space-y-1.5'>
      <Label htmlFor={key}>{label}</Label>
      <Input
        id={key}
        type={type}
        value={v[key]}
        onChange={(e) => setV({ ...v, [key]: e.target.value })}
      />
      {hint && (
        <Text size='xs' variant='muted'>
          {hint}
        </Text>
      )}
    </div>
  );

  return (
    <form
      className='mx-auto max-w-xl space-y-5'
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await fetch('/api/invoicing/settings', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(v),
          });
          const result = await res.json();
          if (result.error) {
            setError(result.error);
            return;
          }
          // The server formats the GST number, so keep its version
          const next = { ...v, gst_number: result.gst_number ?? '' };
          setV(next);
          setSaved(next);
          toast.success('Settings saved.');
          router.refresh();
        });
      }}
    >
      {field(
        'gst_number',
        'GST number',
        'Format 123456789 RT0001. Printed on quotes and invoices that charge GST; sending them is blocked until this is set.'
      )}
      {field(
        'etransfer_email',
        'e-Transfer email',
        'Where customers send deposits and balances.',
        'email'
      )}
      {field('phone', 'Business phone', 'Shown on quotes, invoices and emails.')}
      {field('email', 'Business email', 'Shown on quotes, invoices and emails.', 'email')}
      <div className='flex items-center justify-between rounded-md border p-3'>
        <div>
          <Label htmlFor='notify_email'>Email me about quote activity</Label>
          <Text size='xs' variant='muted'>
            Viewed, accepted, declined and change requests. Everything is also in the
            activity feed.
          </Text>
        </div>
        <Switch
          id='notify_email'
          checked={v.notify_email}
          onCheckedChange={(c) => setV({ ...v, notify_email: c })}
        />
      </div>
      {error && (
        <Text size='sm' className='text-destructive'>
          {error}
        </Text>
      )}
      <Button type='submit' disabled={isPending || !changed}>
        {isPending && <Spinner />}
        Save Settings
      </Button>
    </form>
  );
}
