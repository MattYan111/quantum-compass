import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { GLOSSARY } from '@/core/glossary';
import { cn } from '@/lib/utils';

interface GlossaryTermProps {
  id: keyof typeof GLOSSARY;
  children?: React.ReactNode;
  className?: string;
}

export function GlossaryTerm({ id, children, className }: GlossaryTermProps) {
  const entry = GLOSSARY[id];
  if (!entry) {
    return <span className={className}>{children}</span>;
  }

  return (
    <Tooltip delayDuration={180}>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className={cn(
            'inline-flex items-center cursor-help border-b border-dotted border-[var(--color-hairline-strong)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink-primary)] transition-colors duration-150',
            className
          )}
        >
          {children ?? entry.term}
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-xs p-4 space-y-2 rounded-[var(--radius-modal)] bg-[var(--color-surface)] border border-[var(--color-hairline-strong)] text-[var(--color-ink-primary)]"
      >
        <p className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--color-ink-primary)]">
          {entry.term}
        </p>
        <p className="font-serif text-[13px] text-[var(--color-ink-secondary)] leading-[1.6]">
          {entry.short}
        </p>
        <p className="font-serif text-[12px] text-[var(--color-ink-secondary)] leading-[1.55] border-t border-[var(--color-hairline)] pt-2">
          <span className="font-sans font-semibold text-[var(--color-accent)]">Why it matters: </span>
          {entry.whyItMatters}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
