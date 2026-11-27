import { useState } from 'react';
import { Check, ChevronDown, FileText, LifeBuoy, Play, RotateCcw, Siren } from 'lucide-react';
import { Pensando } from '../../components/Pensando';
import { Button, ErrorNote } from '../../components/ui';
import { precisaResgate, proximoBloco, TEMPOS, type Resgate } from '../../domain/resgate';
import { quantoFalta } from '../../domain/prontidao';
import { chaveFolha, chaveMontar, comecarBloco, gerarFolha, iniciarResgate } from '../../lib/resgate';
import { cn } from '../../lib/utils';
import { useIALigada } from '../../store/conexoes';
import { useResgate } from '../../store/resgate';
import { useTarefa } from '../../store/tarefas';
import { useLinhasPainel, type LinhaPainel } from './painelProvasDados';

// Modo Resgate no Lobby (Hugo, 27/11/2026): prova amanhã e quase nada estudado. Um cartão no
// topo: quanto tempo você tem → o professor faz a triagem → blocos curtos, na ordem, até a hora
// de dormir. Some quando a prova passa ou é marcada como entregue.

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const rotuloTempo = (m: number) => (m >= 240 ? '4h+' : `${m / 60}h`);

export function ResgateCard() {
  const linhas = useLinhasPainel();
  const porEntrega = useResgate((s) => s.porEntrega);
  // A prova que precisa de resgate (ou que já tem um plano e ainda não passou).
  const linha = linhas.find((l) => l.e.status !== 'entregue' && l.p.diasFaltam !== undefined && l.p.diasFaltam >= 0 && (porEntrega[l.e.id] || precisaResgate(l.e, l.p)));
  if (!linha) return null;
  return <Cartao linha={linha} r={porEntrega[linha.e.id]} />;
}

function Cartao({ linha, r }: { linha: LinhaPainel; r?: Resgate }) {
  const { e, p, materia } = linha;
  const aiOn = useIALigada();
  const [minutos, setMinutos] = useState<number>(120);
  const montando = useTarefa(chaveMontar(e.id));
  const folhaT = useTarefa(chaveFolha(e.id));
  const [verCorte, setVerCorte] = useState(false);
  const [verFolha, setVerFolha] = useState(false);
  const hoje = p.diasFaltam === 0;

  return (
    <section className="rounded-lg border-2 border-warn/70 bg-panel p-4 shadow-[0_0_40px_-12px_var(--color-warn)] md:p-5" aria-label="Modo Resgate">
      <header className="flex flex-wrap items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-warn/60 bg-warn/10 text-warn">
          <Siren size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="fonte-titulo text-[10px] uppercase tracking-[0.3em] text-warn">Modo resgate · {quantoFalta(p.diasFaltam)}</p>
          <h2 className="text-lg font-bold text-fg">
            {e.titulo}
            {materia ? <span className="text-muted"> · {materia}</span> : null}
          </h2>
          {!r && <p className="mt-1 text-sm text-muted">Não sabe quase nada? Normal, dá pra salvar. O professor lê os seus slides, escolhe o que mais dá nota e ensina só isso, em blocos curtos.</p>}
        </div>
        {r && (
          <div className="text-right font-mono text-xs">
            <p className="text-fg">
              {r.feitos.length}/{r.plano.blocos.length} blocos
            </p>
            <p className="text-warn">para às {hhmm(r.pararEm)}</p>
          </div>
        )}
      </header>

      {!r ? (
        <div className="mt-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-muted">Quanto tempo você tem hoje (contando que precisa dormir)?</p>
          <div className="flex flex-wrap gap-2">
            {TEMPOS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMinutos(m)}
                className={cn('chip-toque rounded border px-4 font-mono text-sm', minutos === m ? 'border-warn bg-warn/15 text-warn' : 'border-line text-fg hover:border-warn/60')}
              >
                {rotuloTempo(m)}
              </button>
            ))}
          </div>
          {montando.rodando ? (
            <Pensando texto="O professor está lendo os seus slides e separando o que mais cai" />
          ) : (
            <Button variant="primary" onClick={() => iniciarResgate(e, minutos)} disabled={!aiOn}>
              <LifeBuoy size={14} /> Montar meu resgate ({rotuloTempo(minutos)})
            </Button>
          )}
          {!aiOn && <p className="text-xs text-muted">Precisa da IA ligada (botão Conexões) pro professor fazer a triagem.</p>}
          <ErrorNote error={montando.erro} />
        </div>
      ) : (
        <Plano r={r} hoje={hoje} verCorte={verCorte} setVerCorte={setVerCorte} verFolha={verFolha} setVerFolha={setVerFolha} folhaRodando={folhaT.rodando} folhaErro={folhaT.erro} />
      )}
    </section>
  );
}

function Plano(p: { r: Resgate; hoje: boolean; verCorte: boolean; setVerCorte: (v: boolean) => void; verFolha: boolean; setVerFolha: (v: boolean) => void; folhaRodando: boolean; folhaErro?: string | null }) {
  const { r } = p;
  const prox = proximoBloco(r);
  const acabou = prox === undefined;
  const total = r.plano.blocos.reduce((n, b) => n + b.minutos, 0);

  return (
    <div className="mt-4 space-y-3">
      {p.hoje ? (
        <p className="rounded border border-accent/50 bg-accent/5 p-2 text-sm">
          <b className="text-accent">Hoje é a prova.</b> Antes de ir: 10 min lendo a folha de revisão e tentando lembrar cada fórmula sem olhar. Nada de conteúdo novo agora.
        </p>
      ) : (
        <p className="text-sm text-fg">
          <b className="text-warn">Estratégia:</b> {r.plano.estrategia}
        </p>
      )}

      <ol className="space-y-2">
        {r.plano.blocos.map((b, i) => {
          const feito = r.feitos.includes(i);
          const agora = i === prox;
          return (
            <li key={i} className={cn('rounded border p-3', agora ? 'border-warn bg-warn/5' : feito ? 'border-accent/40 opacity-75' : 'border-line')}>
              <div className="flex flex-wrap items-start gap-2">
                <span className={cn('font-mono text-xs', feito ? 'text-accent' : agora ? 'text-warn' : 'text-muted')}>{feito ? '✓' : `${i + 1}.`}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-fg">
                    {b.titulo} <span className="font-mono text-[11px] font-normal text-muted">· ~{b.minutos} min</span>
                  </p>
                  <p className={cn('text-xs text-fg', feito && 'line-clamp-2')}>🎯 {b.saberFazer}</p>
                  {(agora || !feito) && (
                    <>
                      <p className="mt-0.5 text-[11px] text-muted">📄 {b.porque}</p>
                      <p className="text-[11px] text-warn">⚠️ {b.pegadinha}</p>
                    </>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  {!feito && (
                    <Button variant={agora ? 'primary' : 'ghost'} className="px-2 py-1 text-[10px]" onClick={() => comecarBloco(r, i)}>
                      <Play size={12} /> {agora ? 'Começar' : 'Abrir'}
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => useResgate.getState().marcarFeito(r.entregaId, i, !feito)}
                    className={cn('toque-icone rounded border px-1.5', feito ? 'border-accent text-accent' : 'border-line text-muted hover:text-accent')}
                    title={feito ? 'Desmarcar' : 'Marcar como feito'}
                    aria-label={feito ? `Desmarcar bloco ${i + 1}` : `Marcar bloco ${i + 1} como feito`}
                  >
                    <Check size={13} />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="font-mono text-[11px] text-muted">
        {total} min de blocos · para às {hhmm(r.pararEm)}: dormir é o que grava o que você estudou. Não vira a noite.
      </p>

      {r.plano.deixaPraLa.length > 0 && (
        <div className="rounded border border-line">
          <button type="button" onClick={() => p.setVerCorte(!p.verCorte)} className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-muted" aria-expanded={p.verCorte}>
            <span>✂️ Fica de fora hoje (de propósito, sem culpa): {r.plano.deixaPraLa.length} assuntos</span>
            <ChevronDown size={14} className={cn('transition-transform', p.verCorte && 'rotate-180')} />
          </button>
          {p.verCorte && (
            <ul className="list-disc space-y-0.5 border-t border-line px-3 py-2 pl-7 text-xs text-muted">
              {r.plano.deixaPraLa.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {r.folha ? (
          <Button variant={acabou || p.hoje ? 'primary' : 'ghost'} onClick={() => p.setVerFolha(!p.verFolha)}>
            <FileText size={14} /> {p.verFolha ? 'Esconder a folha' : 'Folha de revisão'}
          </Button>
        ) : p.folhaRodando ? (
          <Pensando texto="Escrevendo a folha de revisão" />
        ) : (
          <Button variant={acabou ? 'primary' : 'ghost'} onClick={() => gerarFolha(r)}>
            <FileText size={14} /> {acabou ? 'Fechar com a folha de revisão' : 'Gerar a folha de revisão'}
          </Button>
        )}
        <button
          type="button"
          onClick={() => confirm('Refazer o plano de resgate? (o que você estudou continua nos tópicos)') && useResgate.getState().apagar(r.entregaId)}
          className="ml-auto flex items-center gap-1 text-[11px] text-muted hover:text-fg"
        >
          <RotateCcw size={12} /> Refazer o plano
        </button>
      </div>
      <ErrorNote error={p.folhaErro} />
      {r.folha && p.verFolha && <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded border border-line bg-bg p-3 font-mono text-xs leading-relaxed text-fg">{r.folha}</pre>}
    </div>
  );
}
