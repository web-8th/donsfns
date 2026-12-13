'use client';

import { Download, X } from 'lucide-react';
import Image from 'next/image';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from '@/components/ui/carousel';
import { Dialog, DialogClose, DialogOverlay, DialogPortal } from '@/components/ui/dialog';

// Ported from tsengphoto (app/collections/[slug]/components/ImageViewer.tsx), with its
// PhotoCarousel folded in and adapted to this project's Radix dialog.

interface ImageViewerProps {
  images: string[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  // Which image to open on
  startIndex?: number;
  showDownloadButton?: boolean;
  // Accessible names, one per image
  alts?: string[];
  title?: string;
}

/**
 * Whether a click inside the viewer missed the picture: the space around it, or the
 * empty bars of an `object-contain` image. Buttons don't count as a miss.
 */
function isOutsideImage(e: React.MouseEvent): boolean {
  const target = e.target as HTMLElement;
  if (target.closest('button')) return false;
  if (!(target instanceof HTMLImageElement) || !target.naturalWidth) return true;
  // The drawn picture inside the img box, as object-contain centers it
  const box = target.getBoundingClientRect();
  const scale = Math.min(
    box.width / target.naturalWidth,
    box.height / target.naturalHeight
  );
  const w = target.naturalWidth * scale;
  const h = target.naturalHeight * scale;
  const left = box.left + (box.width - w) / 2;
  const top = box.top + (box.height - h) / 2;
  return (
    e.clientX < left || e.clientX > left + w || e.clientY < top || e.clientY > top + h
  );
}

/** Full-screen lightbox: views images over the page instead of opening a new tab. */
export function ImageViewer({
  images,
  isOpen,
  onOpenChange,
  startIndex = 0,
  showDownloadButton = false,
  alts,
  title = 'Image viewer',
}: ImageViewerProps) {
  const [api, setApi] = useState<CarouselApi>();
  const [currentIndex, setCurrentIndex] = useState(startIndex);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrentIndex(api.selectedScrollSnap());
    api.on('select', onSelect);
    return () => {
      api.off('select', onSelect);
    };
  }, [api]);

  const handleDownload = async () => {
    const url = images[currentIndex];
    const blob = await (await fetch(url)).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `image-${currentIndex + 1}.jpg`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className='bg-black/80' />
        {/* On mobile the buttons sit in a row just above the image, not over it; from sm
            up the image is a centered box with the buttons in its corner */}
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onClick={(e) => isOutsideImage(e) && onOpenChange(false)}
          className='fixed inset-0 z-50 flex flex-col justify-center gap-2 overflow-hidden
            border-0 bg-transparent p-0 shadow-none outline-none sm:inset-auto
            sm:top-[50%] sm:left-[50%] sm:block sm:h-auto sm:w-full
            sm:max-w-[min(95vw,calc(95vh*16/9))] sm:translate-x-[-50%]
            sm:translate-y-[-50%]'
        >
          <DialogPrimitive.Title className='sr-only'>{title}</DialogPrimitive.Title>
          <div
            className='flex items-center justify-end gap-2 px-4 sm:absolute sm:top-2
              sm:right-2 sm:z-10 sm:px-0'
          >
            {showDownloadButton && (
              <Button
                variant='outline'
                size='icon'
                aria-label='Download image'
                onClick={handleDownload}
              >
                <Download className='size-5' />
              </Button>
            )}
            <DialogClose asChild>
              <Button variant='outline' size='icon' aria-label='Close'>
                <X className='size-5' />
              </Button>
            </DialogClose>
          </div>

          {images.length > 0 && (
            <Carousel
              setApi={setApi}
              opts={{ loop: images.length > 1, startIndex }}
              className='w-full'
            >
              <CarouselContent className='ml-0!'>
                {images.map((src, i) => (
                  <CarouselItem key={src} className='flex basis-full items-center pl-0!'>
                    {/* Mobile: the image is as tall as it really is (up to 80dvh), so
                        the buttons above it sit right on its top edge */}
                    <div className='relative w-full sm:aspect-video sm:max-h-[90vh]'>
                      <Image
                        src={src}
                        alt={alts?.[i] ?? `Image ${i + 1}`}
                        width={0}
                        height={0}
                        unoptimized
                        sizes='100vw'
                        className='h-auto max-h-[80dvh] w-full object-contain sm:absolute
                          sm:inset-0 sm:h-full sm:max-h-none'
                      />
                    </div>
                  </CarouselItem>
                ))}
              </CarouselContent>
              {images.length > 1 && (
                <>
                  <CarouselPrevious className='left-4 hidden sm:flex' />
                  <CarouselNext className='right-4 hidden sm:flex' />
                </>
              )}
            </Carousel>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
