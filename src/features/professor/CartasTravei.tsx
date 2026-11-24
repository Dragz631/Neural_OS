import { memo, useEffect, useMemo, useState } from 'react';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { Excalidraw } from '@excalidraw/excalidraw';
import { Eye, EyeOff, PenLine, X } from 'lucide-react';
import { useCartas, NOME_ORIGEM, type CartaTravei } from '../../store/cartas';
import { useNav } from '../../store/nav';
import { useTema } from '../../store/tema';
import { useBoards } from '../lousa/boardsStore';
import { modoQuadro } from '../lousa/temaQuadro';
import { Orbe } from '../../components/Orbe';
import { cenaParaElementos } from './aulaParaQuadro';

// As cartas "Travei aqui" moram DENTRO do chat, no topo dele (tela dividida, 24/11/2026:
// antes flutuavam ao lado presas por um fio e cobriam a aula). A da frente fica aberta;
// as outras viram fichinhas numa fila, e tocar numa traz ela pra frente. Igual no PC,
// no tablet e no celular, porque o chat é que muda de lugar, não as cartas.

/** Mini lousa só de leitura com o desenho do professor. */
const MiniLousa = memo(function MiniLousa({ carta }: { carta: CartaTravei }) {
  const modo = useTema((s) => modoQuadro(s.valores));
  const elementos = useMemo(() => (carta.cena ? cenaParaElementos(carta.topico, carta.cena) : []), [carta.cena, carta.topico]);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  // O desenho inteiro cabe na carta (sem passar de 100%).
  useEffect(() => {
    if (!api) return;
    const id = requestAnimationFrame(() => api.setViewport({ target: api.getSceneElements(), fit: 'scale-down' }));
    return () => cancelAnimationFrame(id);
  }, [api]);
  if (!elementos.length) return null;
  return (
    <div className="carta-lousa h-[170px] overflow-hidden rounded border border-line">
      <Excalidraw
        onExcalidrawAPI={setApi}
        initialData={{ elements: elementos, appState: { viewBackgroundColor: 'transparent' }, scrollToContent: true }}
        viewModeEnabled
        zenModeEnabled
        theme={modo}
        langCode="pt-BR"
        UIOptions={{ canvasActions: { changeViewBackgroundColor: false, clearCanvas: false, export: false, loadScene: false, saveToActiveFile: false, toggleTheme: false, saveAsImage: false } }}
      />
    </div>
  );
});

function Carta({ c }: { c: CartaTravei }) {
  const go = useNav((s) => s.go);
  const lousaId = useBoards((s) => s.boards.find((b) => b.traveiDe === c.topicId)?.id);
  const pensando = !c.texto && !c.erro;
  const quando = new Date(c.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="carta-entra flex flex-col rounded-lg border-2 border-warn/70 bg-panel">
      <header className="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5">
        <span className="fonte-titulo text-[10px] font-bold uppercase tracking-[0.2em] text-warn">Travei aqui</span>
        <span className="min-w-0 flex-1 truncate text-[10px] text-muted" title={`${c.materia ? `${c.materia} › ` : ''}${c.topico} · ${NOME_ORIGEM[c.origem]} · ${quando}`}>
          {NOME_ORIGEM[c.origem]} · {quando}
        </span>
        <button type="button" onClick={() => useCartas.getState().atualizar(c.id, { escondida: true })} className="toque-icone rounded text-muted hover:text-fg" title="Recolher (vira uma fichinha aqui embaixo)">
          <EyeOff size={13} />
        </button>
        <button
          type="button"
          disabled={!c.naLousa || !lousaId}
          onClick={() => {
            if (!lousaId) return;
            useBoards.getState().setActive(lousaId);
            go('lousa');
          }}
          className="toque-icone rounded text-muted hover:text-accent disabled:opacity-30"
          title={c.naLousa ? 'Abrir na sua Lousa (grupo do professor)' : 'Ainda indo pra Lousa…'}
        >
          <PenLine size={13} />
        </button>
        <button type="button" onClick={() => useCartas.getState().atualizar(c.id, { fechada: true })} className="toque-icone rounded text-muted hover:text-fg" title="Entendi: tirar da pilha (continua na Lousa)">
          <X size={13} />
        </button>
      </header>
      <div className="space-y-2 p-2.5 text-xs">
        <p className="line-clamp-3 border-l-2 border-warn/60 pl-1.5 text-muted">“{c.trecho}”</p>
        {pensando ? (
          <div className="flex items-center gap-2 text-muted">
            <Orbe estado="thinking" tamanho={22} /> O professor está desenhando só essa parte…
          </div>
        ) : c.erro ? (
          <p className="text-warn">{c.erro}</p>
        ) : (
          <>
            <MiniLousa carta={c} />
            <p className="whitespace-pre-wrap leading-snug text-fg">{c.texto}</p>
          </>
        )}
      </div>
    </div>
  );
}

/** As cartas abertas deste tópico, no topo do chat: a da frente inteira, as outras em fichinhas. */
export function CartasTravei({ topicId }: { topicId: string }) {
  const todas = useCartas((s) => s.cartas);
  const abertas = useMemo(() => todas.filter((c) => c.topicId === topicId && !c.fechada), [todas, topicId]);
  const [frenteId, setFrenteId] = useState<string | undefined>();
  if (!abertas.length) return null;
  // A da frente: a que ele escolheu na fila; senão a mais nova que não está recolhida.
  const frente = abertas.find((c) => c.id === frenteId && !c.escondida) ?? abertas.find((c) => !c.escondida);
  const fila = abertas.filter((c) => c !== frente).slice(0, 8);
  return (
    <section aria-label="Cartas Travei aqui" className="max-h-[55%] shrink-0 space-y-2 overflow-y-auto overscroll-contain border-b border-warn/40 bg-panel-2/60 p-2">
      {frente && <Carta key={frente.id} c={frente} />}
      {fila.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="fonte-titulo text-[9px] uppercase tracking-[0.2em] text-warn/80">{frente ? 'outras' : 'cartas'}</span>
          {fila.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                useCartas.getState().atualizar(c.id, { escondida: false });
                setFrenteId(c.id);
              }}
              className="flex min-h-8 max-w-[11rem] items-center gap-1 rounded border border-warn/50 bg-panel px-2 text-left text-[10px] text-muted hover:border-warn hover:text-fg"
              title={`Abrir a carta: “${c.trecho.slice(0, 80)}”`}
            >
              <Eye size={11} className="shrink-0 text-warn" />
              <span className="truncate">{c.trecho}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
