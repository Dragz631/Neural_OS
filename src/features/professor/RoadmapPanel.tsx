import { useMemo, useState } from 'react';
import { GraduationCap, Lock, Map as MapaIcon, Sparkles } from 'lucide-react';
import { acharTopico, estadoDaTrilha, normalizar, type ItemRoadmap, type TipoItem } from '../../domain/roadmap';
import { topicosProvados } from '../../domain/prova';
import { useRascunhos } from '../../store/rascunhos';
import { montarTrilha } from '../../lib/trilha';
import { PerguntasDaTrilha } from '../lobby/TargetTerminal';
import { useTarefa } from '../../store/tarefas';

import { useIALigada } from '../../store/conexoes';
import { useRoadmaps } from '../../store/roadmaps';
import { useStudy } from '../../store/study';
import { Badge, Button, Empty, ErrorNote, Input, Panel, ProgressBar } from '../../components/ui';
import { cn } from '../../lib/utils';
import { useBoards } from '../lousa/boardsStore';
import { Board } from '../lousa/LousaPage';


const ROTULO: Record<TipoItem, string> = { essencial: 'essencial', opcional: 'opcional', alternativa: 'escolha uma' };

/**
 * Roadmap da matéria (estilo roadmap.sh), criado pelo professor. A lousa do roadmap
 * é uma só por matéria; refazer troca por uma nova, sem acumular notas.
 */
export function RoadmapPanel({ subjectId, onEstudar }: { subjectId: string; onEstudar: (topicId: string) => void }) {
  const subject = useStudy((s) => s.subjects.find((x) => x.id === subjectId));
  const topics = useStudy((s) => s.topics);
  const roadmap = useRoadmaps((s) => s.porMateria[subjectId]);
  const aiOn = useIALigada();
  const chave = `roadmap:${subjectId}`;
  const { rodando: loading, erro: error } = useTarefa(chave);
  const [visao, setVisao] = useState<'lista' | 'desenho'>('lista');
  const lousa = useBoards((s) => s.boards.find((b) => b.roadmapDe === subjectId));

  const daMateria = useMemo(() => topics.filter((t) => t.subjectId === subjectId), [topics, subjectId]);
  // Trava de domínio: a etapa seguinte só abre com os essenciais anteriores PROVADOS (prova da IA, 70+).
  const sessions = useStudy((s) => s.sessions);
  const provadosIds = useMemo(() => topicosProvados(sessions), [sessions]);
  const provado = (titulo: string) => {
    const t = acharTopico(daMateria, titulo);
    return !!t && provadosIds.has(t.id);
  };
  const estados = roadmap ? estadoDaTrilha(roadmap, provado) : [];
  const [trancado, setTrancado] = useState<{ item: ItemRoadmap; faltam: string[] } | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [pedido, setPedido] = useState('');

  if (!subject) return null;

  /** Refazer com pedido ("mais básico", "foca em mapas"); sem pedido, refaz do zero com o que ele já contou. */
  const refazer = (pedido?: string) => {
    if (!confirm('Refazer a trilha troca a lousa dela por uma nova (o que você anotou nela se perde). Os tópicos e as provas ficam. Continuar?')) return;
    setPedindo(false);
    setPedido('');
    montarTrilha(subjectId, pedido?.trim() ? { refazer: pedido.trim() } : {});
  };

  const estudar = (item: ItemRoadmap) => {
    const existente = acharTopico(daMateria, item.titulo);
    const id = existente?.id ?? useStudy.getState().addTopic({ subjectId, title: item.titulo });
    onEstudar(id);
  };
  /** "Já sei isso": abre direto a prova (a aula fica escondida). Pular etapa, só provando. */
  const provarAgora = (item: ItemRoadmap) => {
    const existente = acharTopico(daMateria, item.titulo);
    const id = existente?.id ?? useStudy.getState().addTopic({ subjectId, title: item.titulo });
    setTrancado(null);
    onEstudar(id);
    useRascunhos.getState().abrirProva(id);
  };

  if (!roadmap) {
    return (
      <Panel title={`Roadmap de ${subject.name}`}>
        <ErrorNote error={error} />
        {loading ? (
          <p className="text-sm text-info">O professor está montando a trilha de {subject.name}…</p>
        ) : aiOn ? (
          <PerguntasDaTrilha subjectId={subjectId} interesseInicial={daMateria[0]?.title ?? ''} />
        ) : (
          <Empty>Ative a IA nas configurações pra o professor montar a trilha de {subject.name}.</Empty>
        )}
      </Panel>
    );
  }

  return (
    <Panel
      title={`Roadmap de ${roadmap.materia}`}
      actions={
        <>
          <Button onClick={() => setVisao(visao === 'lista' ? 'desenho' : 'lista')} disabled={!lousa}>
            <MapaIcon size={14} /> {visao === 'lista' ? 'Ver desenhado' : 'Ver em lista'}
          </Button>
          <Button onClick={() => setPedindo((v) => !v)} disabled={!aiOn || loading}>
            <Sparkles size={14} /> {loading ? 'Refazendo…' : 'Refazer'}
          </Button>
        </>
      }
    >
      <ErrorNote error={error} />
      {pedindo && !loading && (
        <form
          className="mb-3 space-y-2 rounded border border-accent/50 bg-accent/5 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (pedido.trim()) refazer(pedido);
          }}
        >
          <p className="text-xs text-fg">O que não ficou bom nesta trilha? O professor refaz mexendo nisso.</p>
          <div className="flex flex-wrap gap-1.5">
            {['Mais básico, do zero', 'Mais curta', 'Mais prática, do dia a dia', 'Foca no que me interessa', 'Tira o que é técnico demais'].map((a) => (
              <button key={a} type="button" onClick={() => refazer(a)} className="rounded border border-line px-2 py-1 text-[11px] hover:border-accent hover:text-accent">
                {a}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <Input value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder='ex.: "quero entender mapas e países, não GPS"' className="min-w-0 flex-1 text-sm" />
            <Button variant="primary" type="submit" disabled={!pedido.trim()}>
              Refazer
            </Button>
          </div>
          <button type="button" onClick={() => refazer()} className="text-[11px] text-muted underline hover:text-fg">
            ou refazer do zero
          </button>
        </form>
      )}
      {roadmap.objetivo && <p className="mb-3 text-sm text-muted">{roadmap.objetivo}</p>}
      {roadmap.conferida && (
        <details className="mb-3 rounded border border-accent/40 bg-accent/5 p-2 text-xs">
          <summary className="cursor-pointer text-accent">
            ✓ Trilha conferida pelo professor revisor{roadmap.conferida.length ? ` · ${roadmap.conferida.length} ajuste(s)` : ' · estava certa'}
          </summary>
          {roadmap.conferida.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">
              {roadmap.conferida.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </details>
      )}
      {visao === 'desenho' && lousa ? (
        <div className="h-[72vh] min-h-[420px] overflow-hidden rounded border border-line">
          <Board key={lousa.id} boardId={lousa.id} name={lousa.name} />
        </div>
      ) : (
        <>
      <p className="mb-3 text-[11px] text-muted">
        Clique num assunto pra estudar com o professor. ✓ = <b className="text-fg">provado</b> (prova corrigida, nota 70+). A próxima etapa abre quando você prova os essenciais da anterior; já sabe? Dá pra pular provando.
      </p>
      {trancado && (
        <div className="mb-3 space-y-2 rounded border border-warn/60 bg-warn/5 p-3 text-xs">
          <p className="text-fg">
            <Lock size={12} className="mr-1 inline text-warn" />
            <b>{trancado.item.titulo}</b> ainda está trancado. Antes, prove: {trancado.faltam.join(', ')}.
          </p>
          <div className="flex flex-wrap gap-2">
            {roadmap.etapas
              .flatMap((e) => e.itens)
              .filter((it) => trancado.faltam.includes(it.titulo))
              .slice(0, 3)
              .map((it) => (
                <Button key={it.titulo} className="px-2 py-1 text-[10px]" onClick={() => { setTrancado(null); estudar(it); }}>
                  Ir pra {it.titulo}
                </Button>
              ))}
            <Button variant="primary" className="px-2 py-1 text-[10px]" onClick={() => provarAgora(trancado.item)}>
              <GraduationCap size={12} /> Já sei isso: provar agora
            </Button>
            <Button className="px-2 py-1 text-[10px]" onClick={() => setTrancado(null)}>
              Fechar
            </Button>
          </div>
        </div>
      )}
      <ol className="space-y-4">
        {roadmap.etapas.map((etapa, i) => {
          const est = estados[i];
          const liberada = est?.liberada ?? true;
          const feitos = est?.provados.size ?? 0;
          return (
            <li key={`${i}-${etapa.titulo}`} className={cn('rounded border bg-bg p-3', liberada ? 'border-line' : 'border-dashed border-line/60')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className={cn('text-sm font-bold', liberada ? 'text-accent' : 'text-muted')}>
                  {!liberada && <Lock size={12} className="mr-1 inline" />}
                  {i + 1}. {etapa.titulo}
                  {etapa.nova && <span className="ml-2 rounded bg-info/20 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-info">novo · slide</span>}
                </h3>
                {etapa.itens.length > 0 && (
                  <span className="text-[11px] text-muted">
                    {feitos}/{etapa.itens.length} provados
                  </span>
                )}
              </div>
              {etapa.porque && <p className="mt-0.5 text-xs text-muted">{etapa.porque}</p>}
              {!liberada && est && <p className="mt-1 text-[11px] text-warn">Trancada: prove antes {est.faltam.slice(0, 3).join(', ')}{est.faltam.length > 3 ? '…' : ''}.</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {etapa.itens.map((it) => {
                  const t = acharTopico(daMateria, it.titulo);
                  const feito = !!est?.provados.has(normalizar(it.titulo));
                  return (
                    <button
                      key={it.titulo}
                      type="button"
                      onClick={() => (liberada || feito ? estudar(it) : setTrancado({ item: it, faltam: est?.faltam ?? [] }))}
                      title={feito ? 'Provado' : !liberada ? 'Trancado: prove a etapa anterior (ou prove que já sabe)' : t ? `Domínio ${t.mastery}%` : 'Ainda não estudado: cria o tópico'}
                      className={cn(
                        'rounded border px-2.5 py-1.5 text-left text-xs hover:border-accent hover:text-accent',
                        it.tipo === 'essencial' && 'border-accent/60 bg-accent/10',
                        it.tipo === 'opcional' && 'border-dashed border-line text-muted',
                        it.tipo === 'alternativa' && 'border-dotted border-info/70 bg-info/10',
                        feito && 'opacity-60',
                        !liberada && !feito && 'opacity-50 grayscale',
                      )}
                    >
                      {feito ? '✓ ' : ''}
                      {it.titulo}
                      <span className="ml-1.5 text-[10px] uppercase tracking-wide text-muted">{ROTULO[it.tipo]}</span>
                      {it.novo && !etapa.nova && <span className="ml-1.5 rounded bg-info/20 px-1 text-[9px] uppercase text-info">novo</span>}
                      {t && !feito && t.mastery > 0 && <ProgressBar value={t.mastery} />}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        <Badge>cheio = essencial</Badge>
        <Badge>tracejado = opcional</Badge>
        <Badge>pontilhado = escolha uma</Badge>
      </div>
        </>
      )}
    </Panel>
  );
}
