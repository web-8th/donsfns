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
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className='fixed top-[50%] left-[50%] z-50 h-auto w-full translate-x-[-50%]
            translate-y-[-50%] overflow-hidden border-0 bg-transparent p-0 shadow-none
            outline-none sm:max-w-[min(95vw,calc(95vh*16/9))]'
        >
          <DialogPrimitive.Title className='sr-only'>{title}</DialogPrimitive.Title>
          <div className='absolute top-2 right-2 z-10 flex items-center gap-2'>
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
                  <CarouselItem key={src} className='basis-full pl-0!'>
                    <div className='relative aspect-video max-h-[90vh] w-full'>
                      <Image
                        src={src}
                        alt={alts?.[i] ?? `Image ${i + 1}`}
                        fill
                        unoptimized
                        sizes='100vw'
                        className='object-contain'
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
