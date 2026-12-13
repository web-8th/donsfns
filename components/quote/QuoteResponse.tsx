'use client';

import { useState, useTransition } from 'react';
import { format } from 'date-fns';
import { Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { DECLINE_REASONS, money } from '@/lib/invoicing/shared';

interface Props {
  token: string;
  status: string;
  canRespond: boolean;
  isExpired: boolean;
  isStale: boolean;
  total: number;
  depositAmount: number;
  depositDue: number;
  etransferEmail: string | null;
  quoteNumber: string;
  hasSketch: boolean;
  signatureName: string | null;
  acceptedAt: string | null;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const { toast } = useToast();
  return (
    <div
      className='flex items-center justify-between gap-4 border-t py-2 first:border-t-0'
    >
      <div>
        <Text size='xs' variant='muted'>
          {label}
        </Text>
        <Text size='sm' className='font-medium break-all'>
          {value}
        </Text>
      </div>
      <Button
        variant='outline'
        size='sm'
        aria-label={`Copy ${label}`}
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          toast.success(`${label} copied.`);
        }}
      >
        <Copy />
        Copy
      </Button>
    </div>
  );
}

export function QuoteResponse(p: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'decline' | 'changes' | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');

  function submit(body: object) {
    startTransition(async () => {
      const res = await fetch(`/api/quote/${p.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: null }));
        toast.error(error ?? 'Something went wrong. Please try again.');
      }
      router.refresh();
    });
  }

  if (p.status === 'accepted') {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {p.depositDue > 0
              ? 'Quote accepted. Next step: your deposit'
              : 'Deposit received'}
          </CardTitle>
        </CardHeader>
        <CardContent className='space-y-4'>
          <Text size='sm' variant='muted'>
            Signed by {p.signatureName}
            {p.acceptedAt && ` on ${format(new Date(p.acceptedAt), 'MMMM d, yyyy')}`}.
            Your signed copy was emailed to you.
          </Text>
          {p.depositDue > 0 ? (
            <>
              <Text size='sm'>
                Open your banking app and send an Interac e-Transfer with the details
                below, or pay by cheque made out to Don&apos;s Fences &amp; Services.
                Materials are ordered once the deposit is received.
              </Text>
              <div className='rounded-md border px-4 py-2'>
                {p.etransferEmail && <CopyRow label='Send to' value={p.etransferEmail} />}
                <CopyRow label='Amount' value={p.depositDue.toFixed(2)} />
                <CopyRow label='Message' value={p.quoteNumber} />
              </div>
            </>
          ) : (
            <Text size='sm'>Thank you. Don will be in touch to schedule the work.</Text>
          )}
        </CardContent>
      </Card>
    );
  }

  if (p.status === 'cancelled') {
    return (
      <Card>
        <CardContent>
          <Text size='sm'>
            This quote was cancelled. Contact Don if you have questions.
          </Text>
        </CardContent>
      </Card>
    );
  }

  if (p.status === 'changes_requested') {
    return (
      <Card>
        <CardContent>
          <Text size='sm'>
            Thanks, Don has your requested changes. You will get an email when the updated
            quote is ready.
          </Text>
        </CardContent>
      </Card>
    );
  }

  if (p.status === 'declined') {
    return (
      <Card>
        <CardContent>
          <Text size='sm'>
            You declined this quote. If you change your mind, contact Don and he can send
            you an updated one.
          </Text>
        </CardContent>
      </Card>
    );
  }

  if (!p.canRespond) {
    return (
      <Card>
        <CardContent>
          <Text size='sm'>
            {p.isExpired
              ? 'This quote has expired. Contact Don for an updated quote.'
              : p.isStale
                ? 'Don is updating this quote. You will get an email when the new version is ready.'
                : 'This quote can no longer be accepted.'}
          </Text>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Accept this quote</CardTitle>
      </CardHeader>
      <CardContent className='space-y-5'>
        <Text size='sm' variant='muted'>
          Total {money(p.total)}. A deposit of {money(p.depositAmount)} is due after you
          accept. Materials are ordered once the deposit is received.
        </Text>
        <div className='flex items-start gap-3'>
          <Checkbox
            id='agree'
            checked={agree}
            onCheckedChange={(v) => setAgree(v === true)}
          />
          <Label htmlFor='agree' className='leading-snug'>
            I accept this quote{p.hasSketch && ', the fence sketch'} and the terms above,
            and agree to pay the deposit of {money(p.depositAmount)}.
          </Label>
        </div>
        <div className='space-y-2'>
          <Label htmlFor='signature'>Full name (your signature)</Label>
          <Input
            id='signature'
            autoComplete='name'
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <Button
          className='w-full sm:w-auto'
          disabled={isPending || !agree || name.trim().length < 2}
          onClick={() => submit({ action: 'accept', name, agree })}
        >
          {isPending && <Spinner />}
          Accept Quote
        </Button>

        <div className='border-t pt-4'>
          {mode === null && (
            <div className='flex flex-wrap gap-x-6'>
              <Button variant='link' className='px-0' onClick={() => setMode('changes')}>
                Request changes
              </Button>
              <Button variant='link' className='px-0' onClick={() => setMode('decline')}>
                Decline this quote
              </Button>
            </div>
          )}
          {mode === 'changes' && (
            <div className='space-y-4'>
              <Label htmlFor='changes'>What would you like changed?</Label>
              <Textarea
                id='changes'
                placeholder='For example: move the gate to the north side, or add 20 ft along the back.'
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className='flex gap-2'>
                <Button
                  disabled={isPending || note.trim().length < 3}
                  onClick={() => submit({ action: 'request_changes', note })}
                >
                  {isPending && <Spinner />}
                  Send to Don
                </Button>
                <Button variant='outline' onClick={() => setMode(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
          {mode === 'decline' && (
            <div className='space-y-4'>
              <Text size='sm' className='font-medium'>
                Why are you declining? (optional)
              </Text>
              <RadioGroup value={reason} onValueChange={setReason}>
                {DECLINE_REASONS.map((r) => (
                  <div key={r} className='flex items-center gap-3'>
                    <RadioGroupItem id={r} value={r} />
                    <Label htmlFor={r}>{r}</Label>
                  </div>
                ))}
              </RadioGroup>
              <Textarea
                aria-label='Note for Don'
                placeholder='Anything else Don should know? (optional)'
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className='flex gap-2'>
                <Button
                  variant='destructive'
                  disabled={isPending}
                  onClick={() =>
                    submit({ action: 'decline', reason: reason || 'Other', note })
                  }
                >
                  Decline Quote
                </Button>
                <Button variant='outline' onClick={() => setMode(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
