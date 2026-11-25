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
            'inline-flex items-center cursor-help border-b border-dotted border-black/25 hover:border-[#0071e3] hover:text-[#1d1d1f] transition-colors',
            className
          )}
        >
          {children ?? entry.term}
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-xs p-3.5 space-y-1.5 rounded-2xl bg-white/95 backdrop-blur-xl border border-black/[0.08] text-[#1d1d1f] shadow-lg"
      >
        <p className="text-[12px] font-semibold text-[#1d1d1f]">{entry.term}</p>
        <p className="text-[12px] text-[#6e6e73] leading-relaxed">{entry.short}</p>
        <p className="text-[11px] text-[#6e6e73] leading-relaxed border-t border-black/[0.06] pt-1.5">
          <span className="font-medium text-[#0071e3]">Why it matters: </span>
          {entry.whyItMatters}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
