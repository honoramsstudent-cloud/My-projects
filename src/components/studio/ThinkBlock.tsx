import { useState } from 'react';
import { ChevronDown, ChevronRight, Cpu } from 'lucide-react';

interface ThinkBlockProps {
  thinking: string;
  isStreamingOpen?: boolean;
  accentHex?: string;
}

export function ThinkBlock({ thinking, isStreamingOpen = false, accentHex = '#4D6BFE' }: ThinkBlockProps) {
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const open = manualOpen ?? isStreamingOpen;

  if (!thinking.trim()) return null;

  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-white/10 dark:bg-slate-900/55">
      <button
        type="button"
        onClick={() => setManualOpen((prev) => !(prev ?? isStreamingOpen))}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-900/4 dark:hover:bg-white/5 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <Cpu className="h-3.5 w-3.5 shrink-0" style={{ color: accentHex }} aria-hidden="true" />
          <span>
            {isStreamingOpen ? 'Raisonnement en cours…' : 'Chaîne de raisonnement'}
          </span>
        </span>
        {open ? (
          <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="border-t border-slate-200/70 dark:border-white/8 px-3.5 py-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap font-mono">
          {thinking}
        </div>
      )}
    </div>
  );
}
