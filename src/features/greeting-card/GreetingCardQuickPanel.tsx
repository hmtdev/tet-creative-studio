import { useI18n } from '../../app/providers/I18nProvider';
import { Input, Textarea } from '../../components/ui/input';

interface GreetingCardQuickPanelProps {
  headline: string;
  recipient: string;
  greeting: string;
  sender: string;
  onChangeHeadline: (v: string) => void;
  onChangeRecipient: (v: string) => void;
  onChangeGreeting: (v: string) => void;
  onChangeSender: (v: string) => void;
}

export function GreetingCardQuickPanel({
  headline,
  recipient,
  greeting,
  sender,
  onChangeHeadline,
  onChangeRecipient,
  onChangeGreeting,
  onChangeSender,
}: GreetingCardQuickPanelProps) {
  const { t } = useI18n();
  const g = t.editor.greetingQuick;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#252525]">{g.title}</h3>
        <p className="text-xs leading-relaxed text-[#665E57]">{g.desc}</p>
      </div>

      <div className="space-y-2.5 border-t border-[#EAE0D2] pt-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{g.headline}</label>
          <Textarea value={headline} onChange={(e) => onChangeHeadline(e.target.value)} rows={2} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{g.recipient}</label>
          <Input value={recipient} onChange={(e) => onChangeRecipient(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{g.greeting}</label>
          <Textarea value={greeting} onChange={(e) => onChangeGreeting(e.target.value)} rows={4} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#665E57]">{g.sender}</label>
          <Textarea value={sender} onChange={(e) => onChangeSender(e.target.value)} rows={2} />
        </div>
      </div>
    </div>
  );
}
