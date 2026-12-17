import { ImagePlus, RefreshCw, X } from 'lucide-react';
import PrivateImage from '@/components/PrivateImage';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

export default function ProcurementImage({ src, label, disabled, onUpload, onRemove }) {
  if (!src && !onUpload) return '—';
  const action = src ? 'Replace image' : 'Add image';
  return (
    <div className="flex items-center gap-2">
      {src && (
        <Dialog>
          <DialogTrigger asChild>
            <button type="button" aria-label={`Preview image for ${label}`}>
              <PrivateImage src={src} alt={label} className="size-12 rounded-md border object-cover" />
            </button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-2xl">
            <DialogTitle>Material Image · {label}</DialogTitle>
            <PrivateImage src={src} alt={label} className="max-h-[70vh] w-full object-contain" />
          </DialogContent>
        </Dialog>
      )}
      {onUpload && (
        <label
          title={action}
          className="relative flex cursor-pointer items-center gap-1 rounded-md border p-2 text-xs focus-within:ring-2 has-[:disabled]:opacity-50"
        >
          {src ? (
            <RefreshCw size={14} />
          ) : (
            <>
              <ImagePlus size={15} /> Add Image
            </>
          )}
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            aria-label={`${action} for ${label}`}
            disabled={disabled}
            onChange={(event) => {
              onUpload(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>
      )}
      {src && onRemove && (
        <button
          type="button"
          disabled={disabled}
          onClick={onRemove}
          aria-label={`Remove image for ${label}`}
          title="Remove Image"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
