import { ArrowRight, Check, Siren } from 'lucide-react';
import { proximoBloco } from '../../domain/resgate';
import type { Id } from '../../domain/types';
import { comecarBloco } from '../../lib/resgate';
import { useNav } from '../../store/nav';
import { resgateAtivo, useResgate } from '../../store/resgate';

// No topo da aula, quando o tópico é um bloco do resgate: em que bloco está, o objetivo e
// "Feito → próximo" (Hugo, 27/11/2026). Sem procurar nada: o próximo bloco abre sozinho.

export function FaixaResgate({ topicId }: { topicId: Id }) {
  useResgate((s) => s.porEntrega); // re-renderiza quando o plano muda
  const r = resgateAtivo();
  const i = r ? r.plano.blocos.findIndex((b) => b.topicId === topicId) : -1;
  if (!r || i < 0) return null;
  const b = r.plano.blocos[i];
  const feito = r.feitos.includes(i);
  const pararEm = new Date(r.pararEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const concluir = () => {
    useResgate.getState().marcarFeito(r.entregaId, i);
    const depois = useResgate.getState().porEntrega[r.entregaId];
    const prox = depois ? proximoBloco(depois) : undefined;
    if (depois && prox !== undefined) comecarBloco(depois, prox);
    else useNav.getState().go('lobby');
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded border border-warn/60 bg-warn/5 px-3 py-2 text-xs">
      <Siren size={15} className="shrink-0 text-warn" />
      <span className="fonte-titulo text-[10px] uppercase tracking-[0.2em] text-warn">
        Resgate · bloco {i + 1} de {r.plano.blocos.length} · ~{b.minutos} min
      </span>
      <span className="min-w-0 flex-1 text-fg">🎯 {b.saberFazer}</span>
      <span className="font-mono text-[11px] text-muted">para às {pararEm}</span>
      {feito ? (
        <span className="flex items-center gap-1 text-accent">
          <Check size={13} /> feito
        </span>
      ) : (
        <button type="button" onClick={concluir} className="flex min-h-9 items-center gap-1 rounded border border-warn bg-warn/10 px-2.5 font-bold uppercase tracking-wider text-warn hover:bg-warn/20" title="Consegui fazer o objetivo: marca e abre o próximo bloco">
          <Check size={13} /> Feito <ArrowRight size={13} /> {i + 1 < r.plano.blocos.length ? 'próximo' : 'fim'}
        </button>
      )}
    </div>
  );
}
