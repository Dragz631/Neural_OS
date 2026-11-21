import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { addDays, formatShort, toLocalDate } from '../../domain/dates';
import { horas, quantoFalta, type Prontidao } from '../../domain/prontidao';
import { useStudy } from '../../store/study';
import { explicaPronto, TIPO_ROTULO, urgente, useLinhasPainel } from './painelProvasDados';

// Painel de provas, testes e trabalhos: quanto falta e quanto já foi estudado.
// A tela cheia é pra virar o celular/PC e mostrar (pedido do Hugo: os pais não
// acreditam que estudar dá trabalho). Sem vermelho: urgente é âmbar.

/** Barra "pronto": limão quando bem, âmbar quando o prazo aperta e falta muito. */
export function BarraPronto({ p, grossa }: { p: Prontidao; grossa?: boolean }) {
  const cor = urgente(p.diasFaltam) && p.pct < 60 ? 'var(--color-warn)' : 'var(--color-accent)';
  return (
    <div className={`${grossa ? 'h-3' : 'h-1.5'} w-full overflow-hidden rounded bg-bg`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct} aria-label="Pronto">
      <div className="h-full transition-all duration-700" style={{ width: `${Math.max(p.pct, p.minutos > 0 ? 3 : 0)}%`, background: cor, boxShadow: `0 0 8px ${cor}` }} />
    </div>
  );
}

export function TelaCheiaProvas({ onClose }: { onClose: () => void }) {
  const linhas = useLinhasPainel();
  const sessions = useStudy((s) => s.sessions);
  const semana = useMemo(() => {
    const desde = addDays(toLocalDate(), -6);
    return sessions.filter((s) => s.date >= desde).reduce((n, s) => n + s.minutes, 0);
  }, [sessions]);
  const fora = linhas.reduce((n, l) => n + l.p.minutosFora, 0);

  useEffect(() => {
    const k = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-label="Provas e prazos, tela cheia" className="fixed inset-0 z-50 overflow-y-auto bg-bg p-4 sm:p-10">
      <button type="button" onClick={onClose} className="fixed right-4 top-4 rounded border border-line bg-panel p-2 text-muted hover:text-fg" aria-label="Fechar">
        <X size={18} />
      </button>
      <header className="mx-auto max-w-5xl pr-10">
        <p className="fonte-titulo text-[11px] font-bold uppercase tracking-[0.3em] text-muted">Neural-OS // o que eu tenho pela frente</p>
        <h1 className="mt-2 text-3xl font-bold text-fg sm:text-5xl">
          {linhas.length} {linhas.length === 1 ? 'entrega' : 'entregas'} <span className="text-accent">na fila</span>
        </h1>
        <div className="mt-4 flex flex-wrap gap-6 text-sm">
          <div>
            <p className="text-3xl font-bold text-accent">{horas(semana)}</p>
            <p className="text-muted">estudadas no app nos últimos 7 dias</p>
          </div>
          {fora > 0 && (
            <div>
              <p className="text-3xl font-bold text-info">{horas(fora)}</p>
              <p className="text-muted">estudadas fora do app (marcadas)</p>
            </div>
          )}
        </div>
      </header>

      <ul className="mx-auto mt-8 grid max-w-5xl gap-4 sm:grid-cols-2">
        {linhas.length === 0 && <li className="text-muted">Nada pendente agora.</li>}
        {linhas.map(({ e, p, materia }) => (
          <li key={e.id} className={`rounded border bg-panel p-5 ${urgente(p.diasFaltam) ? 'border-warn/70' : 'border-line'}`}>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted">
                  {TIPO_ROTULO[e.tipo]}
                  {materia && <span className="text-info"> · {materia}</span>}
                </p>
                <p className="mt-1 text-lg font-bold leading-snug text-fg">{e.titulo}</p>
              </div>
              <div className="flex shrink-0 items-baseline gap-2 sm:block sm:text-right">
                <p className={`text-2xl font-bold ${urgente(p.diasFaltam) ? 'text-warn' : 'text-fg'}`}>{quantoFalta(p.diasFaltam)}</p>
                {e.prazo && <p className="text-xs text-muted">{formatShort(e.prazo)}</p>}
              </div>
            </div>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted">pronto</span>
                <span className="font-bold text-fg">{p.pct}%</span>
              </div>
              <BarraPronto p={p} grossa />
              <p className="mt-2 text-xs text-muted">
                {explicaPronto(p)}
                {p.base === 'topicos' && ` · ${horas(p.minutos)} de estudo`}
                {p.minutosFora > 0 && ` (${horas(p.minutosFora)} fora do app)`}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>,
    document.body,
  );
}
