'use client';

import { FileText } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';

import { cn } from '@/lib/utils';
import { ImageViewer } from '@/components/ImageViewer';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/Text';

interface SignedSketch {
  path: string;
  name: string;
  type: string;
  url: string;
}

interface Props {
  sketches: SignedSketch[];
  // Grid of tiles
  className?: string;
  // Each tile's box (size/aspect)
  tileClassName?: string;
  imageClassName?: string;
  sizes?: string;
  // Alt text prefix; each sketch's file name is added after it. A string, not a
  // function, so server pages can pass it
  altPrefix?: string;
}

/** Fence sketch tiles. Images open in an on-page viewer; PDFs open in a new tab. */
export function SketchGallery({
  sketches,
  className,
  tileClassName,
  imageClassName = 'object-cover',
  sizes = '300px',
  altPrefix = 'Fence sketch',
}: Props) {
  const alt = (s: SignedSketch) => `${altPrefix} ${s.name}`;
  const images = sketches.filter((s) => s.type.startsWith('image/'));
  const [openAt, setOpenAt] = useState<number | null>(null);

  return (
    <>
      <div className={className}>
        {sketches.map((s) =>
          s.type.startsWith('image/') ? (
            <Button
              key={s.path}
              type='button'
              variant='ghost'
              aria-label={`View ${alt(s)}`}
              onClick={() => setOpenAt(images.indexOf(s))}
              className={cn(
                `group relative block h-auto w-full cursor-zoom-in overflow-hidden
                  rounded-md border bg-muted/30 p-0`,
                tileClassName
              )}
            >
              <Image
                src={s.url}
                alt={alt(s)}
                fill
                unoptimized
                sizes={sizes}
                // Dims on hover, so the tile reads as clickable
                className={cn(
                  'transition-[filter] group-hover:brightness-75',
                  imageClassName
                )}
              />
            </Button>
          ) : (
            <a
              key={s.path}
              href={s.url}
              target='_blank'
              rel='noreferrer'
              className={cn(
                `flex flex-col items-center justify-center gap-2 rounded-md border
                  bg-muted/30`,
                tileClassName
              )}
            >
              <FileText className='size-8 text-muted-foreground' />
              <Text size='xs'>{s.name}</Text>
            </a>
          )
        )}
      </div>
      <ImageViewer
        key={openAt ?? 'closed'}
        images={images.map((s) => s.url)}
        alts={images.map(alt)}
        title='Fence sketch'
        isOpen={openAt !== null}
        startIndex={openAt ?? 0}
        onOpenChange={(o) => !o && setOpenAt(null)}
      />
    </>
  );
}
