import { createPortal } from 'react-dom';
import { Cpu, Link2, MoreHorizontal, Palette, Settings, Smartphone, X, type LucideIcon } from 'lucide-react';
import { TABS, useNav, type TabId } from '../store/nav';
import { useUI } from '../store/ui';
import { useConexoes } from '../store/conexoes';
import { cn } from '../lib/utils';
import { BotaoTour } from './Tour';
import { ICONE_ABA, NOME_CURTO } from './abas';

// Celular com cara de app: as abas descem pra uma barra fixa embaixo, no alcance do polegar.
// Cinco lugares fixos (os que mais se usa) e "Mais" abre uma folha com o resto e os ajustes.
// No PC esta barra nem aparece: lá as abas continuam no topo.

const FIXAS: TabId[] = ['lobby', 'professor', 'arvore', 'horario'];
const NO_MAIS: TabId[] = ['sandbox', 'lousa', 'dungeon'];

export function AbasCelular() {
  const { tab, go } = useNav();
  const painel = useUI((s) => s.painel);
  const abrir = useUI((s) => s.abrir);
  const fechar = useUI((s) => s.fechar);
  const maisAtivo = NO_MAIS.includes(tab);

  const aba = (id: TabId) => {
    const Icone = ICONE_ABA[id];
    const ativa = tab === id;
    return (
      <button
        key={id}
        type="button"
        data-tour={`aba-${id}`}
        aria-current={ativa ? 'page' : undefined}
        onClick={() => go(id)}
        className={cn('aba-baixo relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5', ativa ? 'text-accent' : 'text-muted active:text-fg')}
      >
        <span className="aba-baixo-marca absolute inset-x-3 top-0 h-0.5 bg-accent shadow-[0_0_8px_var(--color-accent)]" aria-hidden />
        <Icone size={20} strokeWidth={ativa ? 2.4 : 1.8} />
        <span className={cn('max-w-full truncate text-[11px] leading-none', ativa && 'font-bold')}>{NOME_CURTO[id]}</span>
      </button>
    );
  };

  return (
    <>
      <nav
        aria-label="Abas"
        className="fixed inset-x-0 bottom-0 z-[45] flex border-t border-line bg-bg/95 backdrop-blur md:hidden"
        style={{ height: 'var(--barra-abas)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {FIXAS.map(aba)}
        <button
          type="button"
          aria-current={maisAtivo ? 'page' : undefined}
          aria-expanded={painel === 'mais'}
          onClick={() => (painel === 'mais' ? fechar() : abrir('mais'))}
          className={cn('aba-baixo relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5', maisAtivo ? 'text-accent' : 'text-muted')}
        >
          <span className="aba-baixo-marca absolute inset-x-3 top-0 h-0.5 bg-accent" aria-hidden />
          {maisAtivo ? (() => { const I = ICONE_ABA[tab]; return <I size={20} strokeWidth={2.4} />; })() : <MoreHorizontal size={20} />}
          <span className={cn('text-[11px] leading-none', maisAtivo && 'font-bold')}>{maisAtivo ? NOME_CURTO[tab] : 'Mais'}</span>
        </button>
      </nav>
      {painel === 'mais' && <FolhaMais onClose={fechar} />}
    </>
  );
}

/** A folha do "Mais": as outras abas em blocos grandes e, embaixo, os ajustes do app. */
function FolhaMais({ onClose }: { onClose: () => void }) {
  const { tab, go } = useNav();
  const abrir = useUI((s) => s.abrir);
  const modelo = useConexoes((s) => s.conexoes.find((c) => c.id === (s.motores.professor ?? s.motores.dificil ?? s.motores.leve)));
  const ajustes: { icone: LucideIcon; rotulo: string; acao: () => void }[] = [
    { icone: Cpu, rotulo: modelo?.nome ?? 'Conectar modelo', acao: () => abrir('conexoes') },
    { icone: Link2, rotulo: 'Fontes', acao: () => abrir('fontes') },
    { icone: Smartphone, rotulo: 'Celular', acao: () => abrir('celular') },
    { icone: Palette, rotulo: 'Aparência', acao: () => abrir('tema') },
    { icone: Settings, rotulo: 'Configurações', acao: () => abrir('config') },
  ];

  return createPortal(
    <div className="fundo-entra fixed inset-0 z-[44] bg-black/60 md:hidden" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mais abas e ajustes"
        onClick={(e) => e.stopPropagation()}
        className="folha-sobe absolute inset-x-0 rounded-t-xl border-t border-line bg-panel px-4 pb-4 pt-2"
        style={{ bottom: 'var(--barra-abas)' }}
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line" aria-hidden />
        <div className="mb-3 flex items-center justify-between">
          <p className="fonte-titulo text-xs font-bold uppercase tracking-[0.18em] text-muted">
            <span className="text-accent">&gt;_</span> mais
          </p>
          <button type="button" onClick={onClose} aria-label="Fechar" className="chip-toque grid min-w-[2.75rem] place-items-center text-muted">
            <X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {NO_MAIS.map((id) => {
            const Icone = ICONE_ABA[id];
            const rotulo = TABS.find((t) => t.id === id)?.label ?? id;
            return (
              <button
                key={id}
                type="button"
                data-tour={`aba-${id}`}
                onClick={() => {
                  go(id);
                  onClose();
                }}
                className={cn('tema-panel relative flex flex-col items-center gap-2 rounded border px-2 py-4 text-xs', tab === id ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-bg text-fg active:border-accent')}
              >
                <Icone size={22} />
                {rotulo}
              </button>
            );
          })}
        </div>
        <div className="mt-3 divide-y divide-line rounded border border-line">
          {ajustes.map(({ icone: Icone, rotulo, acao }) => (
            <button key={rotulo} type="button" onClick={acao} className="flex min-h-[2.75rem] w-full items-center gap-3 px-3 text-left text-sm text-fg active:bg-panel-2">
              <Icone size={16} className="text-muted" />
              <span className="truncate">{rotulo}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex justify-end">
          <BotaoTour />
        </div>
      </div>
    </div>,
    document.body,
  );
}
