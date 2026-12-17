import { Download } from 'lucide-react';
import { useI18n } from '../../app/providers/I18nProvider';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';

interface PreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageUrl: string | null;
  designName: string;
  onOpenExport: () => void;
}

export function PreviewModal({
  open,
  onOpenChange,
  imageUrl,
  designName,
  onOpenExport,
}: PreviewModalProps) {
  const { t } = useI18n();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{designName}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-1 items-center justify-center overflow-auto bg-[#252525] p-6">
          {imageUrl && (
            <img
              src={imageUrl}
              alt={designName}
              className="max-h-[70vh] max-w-full rounded shadow-2xl object-contain"
            />
          )}
        </div>
        <div className="flex justify-end border-t border-[#EAE0D2] bg-[#FFF9F0] px-6 py-3">
          <Button
            onClick={() => {
              onOpenChange(false);
              onOpenExport();
            }}
          >
            <Download className="h-4 w-4" />
            {t.editor.download}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
