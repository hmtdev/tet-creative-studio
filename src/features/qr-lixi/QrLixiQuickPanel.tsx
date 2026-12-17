import { QrCode } from 'lucide-react';
import { useI18n } from '../../app/providers/I18nProvider';
import { Button } from '../../components/ui/button';
import { Input, Textarea } from '../../components/ui/input';

interface QrLixiQuickPanelProps {
  sender: string;
  recipient: string;
  greeting: string;
  onChangeSender: (v: string) => void;
  onChangeRecipient: (v: string) => void;
  onChangeGreeting: (v: string) => void;
  onOpenQrTab: () => void;
}

export function QrLixiQuickPanel({
  sender,
  recipient,
  greeting,
  onChangeSender,
  onChangeRecipient,
  onChangeGreeting,
  onOpenQrTab,
}: QrLixiQuickPanelProps) {
  const { t } = useI18n();
  const q = t.editor.qrLixiQuick;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#252525]">{q.title}</h3>
        <p className="text-xs leading-relaxed text-[#665E57]">{q.desc}</p>
      </div>

      <Button className="w-full" onClick={onOpenQrTab}>
        <QrCode className="h-4 w-4" />
        {q.openQrTab}
      </Button>

      <div className="space-y-2.5 border-t border-[#EAE0D2] pt-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{q.recipient}</label>
          <Input value={recipient} onChange={(e) => onChangeRecipient(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{q.greeting}</label>
          <Textarea value={greeting} onChange={(e) => onChangeGreeting(e.target.value)} rows={4} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{q.sender}</label>
          <Input value={sender} onChange={(e) => onChangeSender(e.target.value)} />
        </div>
      </div>
    </div>
  );
}
