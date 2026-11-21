import { useEffect, useState } from 'react';
import { Expand, ListChecks, RefreshCw } from 'lucide-react';
import { quantoFalta } from '../../domain/prontidao';
import { hojeTemQuePuxar, puxarPrazosDoNotion } from '../../lib/prazosNotion';
import { Button, Empty, Panel } from '../../components/ui';
import { CollegeTracker } from './CollegeTracker';
import { BarraPronto, TelaCheiaProvas } from './PainelProvas';
import { explicaPronto, TIPO_ROTULO, urgente, useLinhasPainel } from './painelProvasDados';

/** Provas, testes e trabalhos: quanto falta e quanto já estudou. "Tela cheia" é pra mostrar. */
export function EntregasCard() {
  const linhas = useLinhasPainel();
  const [aberto, setAberto] = useState(false);
  const [cheia, setCheia] = useState(false);
  const [puxando, setPuxando] = useState(false);
  const [aviso, setAviso] = useState('');

  const puxar = async (manual: boolean) => {
    setPuxando(true);
    const r = await puxarPrazosDoNotion();
    setPuxando(false);
    if (r.erro) setAviso(manual ? `Notion: ${r.erro}` : '');
    else setAviso(r.novos ? `${r.novos} nova(s) do Notion` : manual ? 'Nada novo no Notion.' : '');
  };

  // Sozinho, no máximo a cada 6 h neste aparelho. Erro calado (o botão mostra o motivo).
  useEffect(() => {
    if (hojeTemQuePuxar()) void puxar(false);
  }, []);

  return (
    <Panel
      title={`Prazos // ${linhas.length}`}
      actions={
        <>
          <button type="button" onClick={() => void puxar(true)} disabled={puxando} className="text-muted hover:text-accent disabled:opacity-50" title="Puxar do Notion" aria-label="Puxar do Notion">
            <RefreshCw size={12} className={puxando ? 'animate-spin' : ''} />
          </button>
          <Button className="px-2 py-1 text-[10px]" onClick={() => setCheia(true)} title="Tela cheia, pra mostrar">
            <Expand size={12} />
          </Button>
          <Button className="px-2 py-1 text-[10px]" onClick={() => setAberto(true)}>
            <ListChecks size={12} /> Abrir
          </Button>
        </>
      }
    >
      {linhas.length === 0 ? (
        <Empty>Nenhuma prova, teste ou trabalho pendente.</Empty>
      ) : (
        <ul className="space-y-2.5">
          {linhas.slice(0, 4).map(({ e, p }) => (
            <li key={e.id} className="text-xs">
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-[9px] font-bold text-muted">{TIPO_ROTULO[e.tipo]}</span>
                <span className="min-w-0 flex-1 truncate" title={e.titulo}>
                  {e.titulo}
                </span>
                <span title={quantoFalta(p.diasFaltam)} className={`shrink-0 ${urgente(p.diasFaltam) ? 'font-bold text-warn' : 'text-muted'}`}>{quantoFalta(p.diasFaltam, true)}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="flex-1">
                  <BarraPronto p={p} />
                </div>
                <span className="shrink-0 text-[10px] text-muted" title={explicaPronto(p)}>
                  {p.pct}%
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {aviso && <p className="mt-2 text-[10px] text-muted">{aviso}</p>}
      <CollegeTracker open={aberto} onClose={() => setAberto(false)} />
      {cheia && <TelaCheiaProvas onClose={() => setCheia(false)} />}
    </Panel>
  );
}
