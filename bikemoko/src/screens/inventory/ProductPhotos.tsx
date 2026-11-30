import { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Star, Trash2 } from 'lucide-react';
import { Button, Modal, toast } from '@/ui/kit';
import { PRODUCT_PHOTO_LIMIT, productPhotoFromFile } from './photo';

/** Small main photo with a neat placeholder. Used in lists, cards and sheets. */
export function ProductThumb({ product, className = 'h-12 w-12' }: { product: { images?: string[]; name: string }; className?: string }) {
  const src = product.images?.[0];
  return (
    <div className={`grid shrink-0 place-items-center overflow-hidden rounded-xl bg-raised text-faint ${className}`}>
      {src ? <img src={src} alt={product.name} loading="lazy" className="h-full w-full object-cover" /> : <ImageIcon className="h-1/2 w-1/2" aria-hidden />}
    </div>
  );
}

/** Photo editor: big main photo, up to 4 thumbnails, set as main, remove. */
export function ProductPhotos({ images, onChange }: { images: string[]; onChange: (next: string[]) => void | Promise<void> }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const full = images.length >= PRODUCT_PHOTO_LIMIT;

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      let next = images;
      for (const f of Array.from(files)) {
        if (next.length >= PRODUCT_PHOTO_LIMIT) break;
        next = [...next, await productPhotoFromFile(f)];
      }
      await onChange(next);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
      if (camera.current) camera.current.value = '';
      if (gallery.current) gallery.current.value = '';
    }
  };
  const remove = (i: number) => setRemoving(i);
  const confirmRemove = () => {
    if (removing !== null) void onChange(images.filter((_, j) => j !== removing));
    setRemoving(null);
  };
  const makeMain = (i: number) => void onChange([images[i], ...images.filter((_, j) => j !== i)]);

  return (
    <div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" data-testid="photo-camera" onChange={(e) => add(e.target.files)} />
      <input ref={gallery} type="file" accept="image/*" multiple className="hidden" data-testid="photo-gallery" onChange={(e) => add(e.target.files)} />
      <button
        type="button"
        disabled={full || busy}
        onClick={() => camera.current?.click()}
        aria-label={images[0] ? 'Main photo' : 'Add a photo'}
        className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-line bg-raised text-muted disabled:cursor-default"
      >
        {images[0] ? (
          <img src={images[0]} alt="Main photo" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm">
            <Camera className="h-8 w-8" />
            {busy ? 'Adding photo...' : 'Tap to take a photo'}
          </span>
        )}
      </button>
      {images.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {images.map((src, i) => (
            <div key={i} className="space-y-1">
              <div className={`aspect-square overflow-hidden rounded-xl border ${i === 0 ? 'border-brand' : 'border-line'}`}>
                <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              </div>
              <div className="flex justify-center gap-1">
                <button type="button" disabled={i === 0} aria-label="Set as main photo" title="Set as main" className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-raised disabled:text-brand-text" onClick={() => makeMain(i)}>
                  <Star className="h-4 w-4" fill={i === 0 ? 'currentColor' : 'none'} />
                </button>
                <button type="button" aria-label="Remove photo" title="Remove" className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-raised hover:text-bad" onClick={() => remove(i)}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        <Button type="button" icon={<ImageIcon className="h-4 w-4" />} disabled={full || busy} onClick={() => gallery.current?.click()}>Choose from gallery</Button>
        <span className="text-xs text-faint">{images.length} of {PRODUCT_PHOTO_LIMIT} photos</span>
      </div>
      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Remove this photo?"
        footer={
          <>
            <Button className="flex-1" onClick={() => setRemoving(null)}>Keep it</Button>
            <Button variant="danger" className="flex-1" onClick={confirmRemove}>Remove photo</Button>
          </>
        }
      >
        {removing !== null && images[removing] && <img src={images[removing]} alt="Photo to remove" className="mx-auto max-h-48 rounded-xl object-contain" />}
      </Modal>
    </div>
  );
}
