import { useEffect, useState } from 'react';
import { restante, ritmoDa } from '../../domain/foco';
import { ComecarFoco, ControlesFoco } from '../../components/Foco';
import { Panel } from '../../components/ui';
import { cn } from '../../lib/utils';
import { useFoco } from '../../store/foco';
import { useStudy } from '../../store/study';

// Cronômetro de verdade (Hugo, 14/11/2026: "fica estranho só uma barrinha, não tenho tanto
// controle"). Relógio grande do bloco atual, a fase, o bloco n/N e os botões grandes.
// É o mesmo estudo guiado da faixa do topo: pausar aqui pausa lá.

const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const FASE = { foco: 'Foco', pausa: 'Pausa', longa: 'Pausa longa', retorno: 'Voltando da pausa', fim: 'Chega por hoje' } as const;

export function CronometroWidget() {
  const sessao = useFoco((s) => s.sessao);
  const target = useStudy((s) => s.target.topicId);
  const topico = useStudy((s) => s.topics.find((t) => t.id === sessao?.topicId)?.title);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!sessao || sessao.duracao === 0) return;
    const id = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(id);
  }, [sessao]);

  if (!sessao) {
    return (
      <Panel title="Cronômetro // estudo guiado">
        <div className="space-y-3">
          <p className="font-mono text-5xl font-bold tabular-nums text-muted/60">00:00</p>
          <ComecarFoco topicId={target} compacto />
        </div>
      </Panel>
    );
  }

  const r = ritmoDa(sessao);
  const falta = restante(sessao, agora);
  const pct = sessao.duracao ? 100 - (falta / sessao.duracao) * 100 : 100;
  const pausado = !!sessao.pausadaEm;
  const emPausa = sessao.fase === 'pausa' || sessao.fase === 'longa';

  return (
    <Panel title="Cronômetro // estudo guiado">
      <div className="space-y-2" title={topico ? `Estudando: ${topico}` : undefined}>
        <p className="truncate text-[11px]">
          <b className={cn('uppercase tracking-[0.2em]', pausado ? 'text-warn' : emPausa ? 'text-info' : 'text-accent')}>{pausado ? 'Pausado' : FASE[sessao.fase]}</b>
          <span className="text-muted">
            {' '}
            · bloco {sessao.bloco}/{sessao.total} · {r.foco}/{r.pausa} min
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <p className={cn('font-mono text-5xl font-bold tabular-nums leading-none', pausado ? 'text-warn' : emPausa ? 'text-info' : 'text-fg')} role="timer" aria-live="off">
            {sessao.duracao ? mmss(falta) : '--:--'}
          </p>
          <div className="flex flex-col gap-1.5 [&_button]:justify-center [&_button]:px-3 [&_button]:py-1.5 [&_button]:text-xs">
            <ControlesFoco comTexto />
          </div>
        </div>
        {sessao.duracao > 0 && (
          <div className="h-1.5 overflow-hidden rounded bg-line">
            <div className={cn('h-full transition-[width] duration-500', emPausa ? 'bg-info' : 'bg-accent')} style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
    </Panel>
  );
}
