import { MoreHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@/components/inos';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function DestructiveActionMenu({
  label,
  onSelect,
  disabled,
  actionTestId,
  triggerTestId,
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          icon={MoreHorizontal}
          aria-label="More actions"
          title="More actions"
          data-testid={triggerTestId}
          disabled={disabled}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[200px]">
        <DropdownMenuItem
          onSelect={onSelect}
          disabled={disabled}
          data-testid={actionTestId}
          className="gap-2 text-[var(--bad-fg)] focus:text-[var(--bad-fg)]"
        >
          <Trash2 size={15} aria-hidden />
          {label}…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
