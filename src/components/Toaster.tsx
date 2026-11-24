import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { dismissToast, useToasts, type ToastItem } from '../store/toast';
import { cn } from '../lib/utils';

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-[calc(var(--barra-abas)+1rem)] left-4 right-4 z-50 flex flex-col items-end gap-2 sm:left-auto" aria-live="polite">
      {toasts.map((t) =>
        t.variant === 'conquista' ? (
          <Conquista key={t.id} t={t} />
        ) : (
          <Aviso key={t.id} t={t} />
        ),
      )}
    </div>
  );
}

function Aviso({ t }: { t: ToastItem }) {
  const Icon = t.variant === 'destructive' ? AlertTriangle : t.variant === 'success' ? CheckCircle2 : Info;
  return (
    <div
      className={cn(
        'fundo-entra pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded border bg-panel p-3 shadow-2xl',
        t.variant === 'destructive' ? 'border-warn text-warn' : t.variant === 'success' ? 'border-accent text-accent' : 'border-line text-fg',
      )}
    >
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold uppercase tracking-wider">{t.title}</div>
        {t.description && <div className="mt-0.5 break-words text-[11px] text-fg/80">{t.description}</div>}
      </div>
      <button type="button" onClick={() => dismissToast(t.id)} className="-m-2 grid size-9 shrink-0 place-items-center text-muted hover:text-fg" aria-label="Fechar aviso">
        <X size={14} />
      </button>
    </div>
  );
}

/**
 * Troféu destravado: uma moldura de terminal que se "imprime" da esquerda pra direita
 * (o único momento do app que merece festa: só vem de aprendizado conferido).
 */
function Conquista({ t }: { t: ToastItem }) {
  return (
    <button
      type="button"
      onClick={() => dismissToast(t.id)}
      aria-label={`Troféu destravado: ${t.title}. Toque pra fechar.`}
      className="trofeu-entra glow pointer-events-auto w-full max-w-sm border border-accent bg-panel px-3 py-2 text-left font-mono shadow-2xl"
    >
      <span className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-accent" aria-hidden>
        <span>+--</span>
        <span className="fonte-titulo font-bold">troféu destravado</span>
        <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">{'-'.repeat(40)}</span>
        <span>+</span>
      </span>
      <span className="my-1 flex items-baseline gap-2 px-1">
        <span className="text-accent" aria-hidden>
          ★
        </span>
        <span className="text-sm font-bold text-fg">{t.title}</span>
        {t.description?.startsWith('+') && <span className="ml-auto text-xs font-bold tabular-nums text-accent">{t.description}</span>}
      </span>
      {t.description && !t.description.startsWith('+') && <span className="block px-1 text-[11px] text-muted">{t.description}</span>}
      <span className="block overflow-hidden whitespace-nowrap text-[11px] text-accent" aria-hidden>
        +{'-'.repeat(60)}
      </span>
    </button>
  );
}
