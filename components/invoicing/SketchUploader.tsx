'use client';

import { useState } from 'react';
import { FileText, ImagePlus, X } from 'lucide-react';
import Image from 'next/image';

import type { Sketch } from '@/types/database';
import { ImageViewer } from '@/components/ImageViewer';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/utils/supabase/client';

const MAX_PX = 2400;

async function sha256(blob: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join(
    ''
  );
}

/** HEIC -> JPEG, then shrink to MAX_PX on the long side. PDFs pass through. */
async function prepare(
  file: File
): Promise<{ blob: Blob; width?: number; height?: number }> {
  if (file.type === 'application/pdf') return { blob: file };
  let src: Blob = file;
  if (/image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
    const heic2any = (await import('heic2any')).default;
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
    src = Array.isArray(out) ? out[0] : out;
  }
  const bmp = await createImageBitmap(src);
  const scale = Math.min(1, MAX_PX / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new Error('Encode failed'))),
      'image/jpeg',
      0.85
    )
  );
  return { blob, width, height };
}

interface Props {
  value: Sketch[];
  onChange: (v: Sketch[]) => void;
  // Signed URLs for sketches already saved (path -> url)
  previews?: Record<string, string>;
}

export function SketchUploader({ value, onChange, previews = {} }: Props) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [viewAt, setViewAt] = useState<number | null>(null);
  // Images with a preview, in order: what the viewer pages through
  const viewable = value
    .filter((s) => s.type.startsWith('image/'))
    .map((s) => ({ s, url: local[s.path] ?? previews[s.path] }))
    .filter((v): v is { s: Sketch; url: string } => !!v.url);

  async function upload(files: FileList | File[]) {
    setBusy(true);
    const added: Sketch[] = [];
    try {
      for (const file of Array.from(files)) {
        const { blob, width, height } = await prepare(file);
        const type = blob.type || file.type;
        const res = await fetch('/api/invoicing/quotes/sketch-upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type }),
        });
        const { path, token, error } = await res.json();
        if (error) throw new Error(error);
        const { error: upErr } = await createClient()
          .storage.from('donsfns_quotes')
          .uploadToSignedUrl(path, token, blob, { contentType: type });
        if (upErr) throw upErr;
        const name =
          type === 'image/jpeg' ? file.name.replace(/\.\w+$/, '.jpg') : file.name;
        added.push({ path, name, type, sha256: await sha256(blob), width, height });
        if (type.startsWith('image/')) {
          setLocal((m) => ({ ...m, [path]: URL.createObjectURL(blob) }));
        }
      }
    } catch (e) {
      toast.error(`Upload failed: ${(e as Error).message}`);
    } finally {
      onChange([...value, ...added]);
      setBusy(false);
    }
  }

  return (
    <div className='space-y-3'>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length) upload(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-md border
          border-dashed p-6 text-center ${dragging ? 'bg-muted' : ''}`}
      >
        {busy ? <Spinner /> : <ImagePlus className='size-6 text-muted-foreground' />}
        <Text size='sm'>Take a photo, choose a file, or drop it here</Text>
        <Text size='xs' variant='muted'>
          Photos (HEIC is converted) or PDF. The customer signs off on these.
        </Text>
        {/* No capture attribute: phones offer camera and photo library/files */}
        <input
          type='file'
          accept='image/*,application/pdf'
          multiple
          className='sr-only'
          disabled={busy}
          onChange={(e) => {
            if (e.target.files?.length) upload(e.target.files);
            e.target.value = '';
          }}
        />
      </label>

      {value.length > 0 && (
        <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
          {value.map((s) => {
            const url = local[s.path] ?? previews[s.path];
            return (
              <div key={s.path} className='relative rounded-md border p-2'>
                {s.type.startsWith('image/') && url ? (
                  <Button
                    type='button'
                    variant='ghost'
                    aria-label={`View ${s.name}`}
                    className='group relative block h-28 w-full cursor-zoom-in p-0'
                    onClick={() => setViewAt(viewable.findIndex((v) => v.s === s))}
                  >
                    <Image
                      src={url}
                      alt={`Fence sketch ${s.name}`}
                      fill
                      unoptimized
                      sizes='200px'
                      // Dims on hover, so the tile reads as clickable
                      className='rounded object-cover transition-[filter]
                        group-hover:brightness-75'
                    />
                  </Button>
                ) : (
                  <div className='flex h-28 items-center justify-center'>
                    <FileText className='size-8 text-muted-foreground' />
                  </div>
                )}
                <Text size='xs' className='mt-1 truncate'>
                  {s.name}
                </Text>
                <Button
                  type='button'
                  size='icon'
                  variant='outline'
                  aria-label={`Remove ${s.name}`}
                  className='absolute right-1 top-1 h-6 w-6 text-destructive
                    hover:bg-destructive/10 hover:text-destructive'
                  onClick={() => onChange(value.filter((x) => x.path !== s.path))}
                >
                  <X />
                </Button>
              </div>
            );
          })}
        </div>
      )}
      <ImageViewer
        key={viewAt ?? 'closed'}
        images={viewable.map((v) => v.url)}
        alts={viewable.map((v) => `Fence sketch ${v.s.name}`)}
        title='Fence sketch'
        isOpen={viewAt !== null}
        startIndex={viewAt ?? 0}
        onOpenChange={(o) => !o && setViewAt(null)}
      />
    </div>
  );
}
