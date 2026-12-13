'use client';

import { Mail, MessageSquare } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatPhone } from '@/components/ui/phone-input';
import { Text } from '@/components/Text';

// Clients always have an email; suppliers may have neither
export interface Contact {
  name: string;
  email: string | null;
  phone: string | null;
}

/**
 * Asks whether to email or text a client or supplier, then opens the device's mail or
 * SMS app. A missing email or phone shows as a disabled option.
 */
export function ContactClientDialog({
  client,
  onOpenChange,
}: {
  client: Contact | undefined;
  onOpenChange: (open: boolean) => void;
}) {
  // sms: links want a bare number: keep digits and a leading +
  const smsNumber = client?.phone?.replace(/(?!^\+)[^\d]/g, '') ?? '';

  return (
    <Dialog open={!!client} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-sm'>
        <DialogHeader>
          <DialogTitle>Contact {client?.name}</DialogTitle>
          <DialogDescription>How do you want to reach them?</DialogDescription>
        </DialogHeader>
        <div className='grid gap-2'>
          {client?.email ? (
            <Button
              variant='outline'
              className='h-auto justify-start py-3'
              asChild
              onClick={() => onOpenChange(false)}
            >
              <a href={`mailto:${client.email}`}>
                <Mail className='h-4 w-4 shrink-0' />
                <span className='flex min-w-0 flex-col items-start'>
                  <Text as='span' variant='label' size='sm'>
                    Email
                  </Text>
                  <Text as='span' variant='muted' size='xs' className='truncate'>
                    {client?.email}
                  </Text>
                </span>
              </a>
            </Button>
          ) : (
            <Button variant='outline' className='h-auto justify-start py-3' disabled>
              <Mail className='h-4 w-4 shrink-0' />
              <span className='flex flex-col items-start'>
                <Text as='span' variant='label' size='sm'>
                  Email
                </Text>
                <Text as='span' variant='muted' size='xs'>
                  No email on file
                </Text>
              </span>
            </Button>
          )}
          {smsNumber ? (
            <Button
              variant='outline'
              className='h-auto justify-start py-3'
              asChild
              onClick={() => onOpenChange(false)}
            >
              <a href={`sms:${smsNumber}`}>
                <MessageSquare className='h-4 w-4 shrink-0' />
                <span className='flex min-w-0 flex-col items-start'>
                  <Text as='span' variant='label' size='sm'>
                    Text
                  </Text>
                  <Text as='span' variant='muted' size='xs'>
                    {formatPhone(client?.phone ?? '')}
                  </Text>
                </span>
              </a>
            </Button>
          ) : (
            <Button variant='outline' className='h-auto justify-start py-3' disabled>
              <MessageSquare className='h-4 w-4 shrink-0' />
              <span className='flex flex-col items-start'>
                <Text as='span' variant='label' size='sm'>
                  Text
                </Text>
                <Text as='span' variant='muted' size='xs'>
                  No phone number on file
                </Text>
              </span>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
