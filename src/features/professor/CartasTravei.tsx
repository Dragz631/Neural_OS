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
import { cn } from '../../lib/utils';
import { cenaParaElementos } from './aulaParaQuadro';

// As cartas "Travei aqui" em volta do chat, como baralho: a mais nova aberta ao lado,
// presa por um fio; as escondidas ficam atrás do chat com só a ponta de fora. Elas se
// posicionam a partir do chat, então arrastar o chat traz as cartas junto.

const CW = 300;
const CH = 360;
const FIO = 36;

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

function Carta({ c, onTopo }: { c: CartaTravei; onTopo: boolean }) {
  const go = useNav((s) => s.go);
  const lousaId = useBoards((s) => s.boards.find((b) => b.traveiDe === c.topicId)?.id);
  const pensando = !c.texto && !c.erro;
  const quando = new Date(c.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className={cn('flex h-full flex-col rounded-lg border-2 border-warn/70 bg-panel shadow-2xl', !onTopo && 'pointer-events-none')}>
      <header className="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5">
        <span className="fonte-titulo text-[10px] font-bold uppercase tracking-[0.2em] text-warn">Travei aqui</span>
        <span className="min-w-0 flex-1 truncate text-[10px] text-muted" title={`${c.materia ? `${c.materia} › ` : ''}${c.topico} · ${NOME_ORIGEM[c.origem]} · ${quando}`}>
          {NOME_ORIGEM[c.origem]} · {quando}
        </span>
        <button type="button" onClick={() => useCartas.getState().atualizar(c.id, { escondida: true })} className="toque-icone rounded text-muted hover:text-fg" title="Esconder atrás do chat">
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
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 text-xs">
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

/** A ponta de uma carta escondida atrás do chat. */
function Ponta({ c, i, style }: { c: CartaTravei; i: number; style: React.CSSProperties }) {
  return (
    <button
      type="button"
      onClick={() => useCartas.getState().atualizar(c.id, { escondida: false })}
      style={style}
      className="fixed z-30 flex w-[60px] items-start justify-start rounded-l-lg border-2 border-r-0 border-warn/60 bg-panel-2 px-1 py-2 text-left shadow-lg transition-transform hover:-translate-x-1.5"
      title={`Mostrar a carta: “${c.trecho.slice(0, 80)}”`}
      aria-label={`Mostrar a carta ${i + 1}`}
    >
      <Eye size={12} className="shrink-0 text-warn" />
    </button>
  );
}

/**
 * Celular: a carta não pode tampar a tela (antes ela + o chat cobriam 96% e prendiam a pessoa).
 * Fica recolhida numa faixa fina em cima do chat; tocar abre a carta inteira por cima da aula.
 */
function CartaCelular({ c }: { c?: CartaTravei }) {
  const [aberta, setAberta] = useState(false);
  if (!c) return null;
  if (!aberta) {
    return (
      <button
        type="button"
        onClick={() => setAberta(true)}
        className="carta-entra fixed inset-x-2 z-40 flex min-h-11 items-center gap-2 rounded-t-lg border-2 border-b-0 border-warn/70 bg-panel px-3 text-left text-xs"
        style={{ bottom: 'calc(var(--barra-abas) + var(--chat-cel))' }}
        aria-label="Abrir a carta Travei aqui"
      >
        <span className="fonte-titulo shrink-0 text-[11px] font-bold uppercase tracking-widest text-warn">Travei aqui</span>
        <span className="min-w-0 flex-1 truncate text-muted">“{c.trecho}”</span>
        <Eye size={14} className="shrink-0 text-warn" />
      </button>
    );
  }
  return (
    <div className="folha-sobe fixed inset-x-2 top-[calc(var(--topo-seguro)+3.5rem)] z-[46] flex flex-col" style={{ bottom: 'calc(var(--barra-abas) + 0.5rem)' }}>
      <button type="button" onClick={() => setAberta(false)} className="mb-1 ml-auto flex min-h-11 items-center gap-1 rounded border border-line bg-panel px-3 text-xs text-muted">
        <EyeOff size={13} /> recolher
      </button>
      <div className="min-h-0 flex-1">
        <Carta c={c} onTopo />
      </div>
    </div>
  );
}

export function CartasTravei({ topicId, chat, celular }: { topicId: string; chat: { x: number; y: number; w: number; h: number }; celular: boolean }) {
  const todas = useCartas((s) => s.cartas);
  const abertas = useMemo(() => todas.filter((c) => c.topicId === topicId && !c.fechada), [todas, topicId]);
  const visiveis = abertas.filter((c) => !c.escondida);
  const escondidas = abertas.filter((c) => c.escondida).slice(0, 5);
  if (!abertas.length) return null;

  if (celular) return <CartaCelular c={visiveis[0]} />;

  // À esquerda do chat; se não couber, à direita.
  const esquerda = chat.x - CW - FIO >= 8;
  const cx = esquerda ? chat.x - CW - FIO : Math.min(window.innerWidth - CW - 8, chat.x + chat.w + FIO);
  const cy = Math.max(56, Math.min(window.innerHeight - CH - 8, chat.y + 40));
  const pilha = visiveis.slice(0, 3);
  // O fio: do meio da carta da frente até a borda do chat.
  const x1 = esquerda ? cx + CW : cx;
  const y1 = cy + 28;
  const x2 = esquerda ? chat.x : chat.x + chat.w;
  const y2 = chat.y + 60;
  const meio = (x1 + x2) / 2;

  return (
    <>
      {pilha.length > 0 && (
        <svg className="pointer-events-none fixed inset-0 z-30 h-full w-full" aria-hidden>
          <path d={`M ${x1} ${y1} C ${meio} ${y1}, ${meio} ${y2}, ${x2} ${y2}`} fill="none" stroke="var(--color-warn)" strokeWidth={2} strokeDasharray="6 5" className="carta-fio" />
          <circle cx={x1} cy={y1} r={4} fill="var(--color-warn)" />
          <circle cx={x2} cy={y2} r={4} fill="var(--color-warn)" />
        </svg>
      )}
      {/* De trás pra frente: a mais nova por cima, as outras deslocadas como baralho. */}
      {[...pilha].reverse().map((c) => {
        const k = pilha.indexOf(c);
        return (
          <div
            key={c.id}
            className="carta-entra fixed"
            style={{
              left: cx + (esquerda ? -k * 12 : k * 12),
              top: cy - k * 10,
              width: CW,
              height: CH,
              zIndex: 39 - k,
              transform: `rotate(${k === 0 ? 0 : (esquerda ? -1 : 1) * k * 2}deg)`,
              opacity: k === 0 ? 1 : 0.85,
            }}
          >
            <Carta c={c} onTopo={k === 0} />
          </div>
        );
      })}
      {escondidas.map((c, i) => (
        <Ponta key={c.id} c={c} i={i} style={{ left: chat.x - 22 - i * 5, top: chat.y + 90 + i * 46, height: 40 }} />
      ))}
    </>
  );
}
