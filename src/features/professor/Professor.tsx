import { Orbe } from '../../components/Orbe';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { FileDown, PenLine, Shapes, Sparkles, Trash2 } from 'lucide-react';
import { formatShort } from '../../domain/dates';
import { isDue } from '../../domain/srs';
import type { Id, Lesson, Topic } from '../../domain/types';
import { toast } from '../../store/toast';
import { gerarCena } from '../../services/ai/cena';
import { generateLesson, type TopicContext } from '../../services/ai/professor';
import { exportTopic } from '../../services/vault';
import { useNav } from '../../store/nav';
import { rodarTarefa, useTarefa } from '../../store/tarefas';
import { useIALigada } from '../../store/conexoes';
import { topicPath, useStudy } from '../../store/study';
import { MateriaPicker, TopicModal } from '../../components/TopicPicker';
import { Badge, Button, Empty, ErrorNote, Label, Modal, Panel, Textarea } from '../../components/ui';
import { cn } from '../../lib/utils';
import { useCelular } from '../../hooks/useCelular';
import { QuadroProfessor } from './QuadroProfessor';
import { QuadroLivre } from './QuadroLivre';
import { ProgressoAula } from './ProgressoAula';
import { useRascunhos } from '../../store/rascunhos';
import { RevisaoGuiada } from '../revisao/RevisaoGuiada';
import { RoadmapPanel } from './RoadmapPanel';
import { ChatProfessor } from './ChatProfessor';
import { TermometroAula } from './TermometroAula';
import { ProvaPanel } from './ProvaPanel';
import { TreinoLeitura } from './TreinoLeitura';
import { FaixaResgate } from './FaixaResgate';
import { ComecarFoco } from '../../components/Foco';
import { NovidadesNotebook } from '../../components/NovidadesNotebook';
import { BotaoTraveiBase } from '../../components/GavetaBase';
import { VideosProfessor } from '../../components/VideosProfessor';
import { useGavetaBase } from '../../store/gavetaBase';
import { useBases } from '../../store/bases';
import { tirarDaAula } from '../../store/aulaJunto';
import { treinar } from '../../store/musculos';
import { apagarMateria, resumoDaMateria } from '../../store/apagarMateria';
import { Select } from '../../components/ui';
import { Divisor } from '../../components/Divisor';
import { LIMITES, useDivisao } from '../../store/divisao';
import { chaveDaAula, useAulaNaTela } from '../../store/aulaNaTela';
import { useBoards } from '../lousa/boardsStore';

type AbaQuadro = 'prof' | 'livre' | 'lado';

/**
 * Os exercícios esperam a explicação aparecer (Hugo, 27/11/2026: respondia sem ter tido a aula).
 * 'gerando' = o professor está escrevendo; 'semAula' = ninguém pediu ainda; 'fora' = existe, mas não está no quadro.
 */
function useEsperaAula(topic: Topic | undefined): 'gerando' | 'semAula' | 'fora' | undefined {
  const { rodando } = useTarefa(`aula:${topic?.id ?? ''}`);
  const chave = topic?.lesson && chaveDaAula(topic.lesson.generatedAt);
  const desenhada = useBoards((s) => !!topic && !!chave && !!s.boards.find((b) => b.quadroDe === topic.id)?.desenhados?.includes(chave));
  const naTela = useAulaNaTela((s) => !!topic && !!chave && s.visivel[topic.id] === chave);
  const liberado = useAulaNaTela((s) => !!topic && !!s.liberado[topic.id]);
  if (!topic || liberado || desenhada || naTela) return undefined;
  if (!topic.lesson) return rodando ? 'gerando' : 'semAula';
  return 'fora';
}

/** A aba do quadro (professor / meu / lado a lado), guardada neste aparelho. */
function useAbaQuadro(): [AbaQuadro, (id: AbaQuadro) => void] {
  const [aba, setAba] = useState<AbaQuadro>(() => {
    try {
      const v = localStorage.getItem('neural-os-aparelho.quadro');
      return v === 'livre' || v === 'lado' ? v : 'prof';
    } catch {
      return 'prof';
    }
  });
  const escolher = (id: AbaQuadro) => {
    setAba(id);
    try {
      localStorage.setItem('neural-os-aparelho.quadro', id);
    } catch {
      // sem armazenamento: só nesta visita
    }
  };
  return [aba, escolher];
}

/** Junta tudo que a IA precisa saber sobre você neste tópico. */
function useTopicContext(topic?: Topic): TopicContext | undefined {
  const subjects = useStudy((s) => s.subjects);
  const topics = useStudy((s) => s.topics);
  const sessions = useStudy((s) => s.sessions);
  return useMemo(() => {
    if (!topic) return undefined;
    const parents: Topic[] = [];
    let p = topics.find((t) => t.id === topic.parentId);
    while (p && parents.length < 5) {
      parents.push(p);
      p = topics.find((t) => t.id === p!.parentId);
    }
    return { topic, subject: subjects.find((s) => s.id === topic.subjectId), parents, sessions: sessions.filter((s) => s.topicId === topic.id) };
  }, [topic, subjects, topics, sessions]);
}

export default function Professor() {
  const navTopicId = useNav((s) => s.topicId);
  const targetTopicId = useStudy((s) => s.target.topicId);
  // Abre sempre no último tópico em que a pessoa estava (mesmo depois de sair da aba ou recarregar).
  const [topicId, setTopicId] = useState<Id | undefined>(() => navTopicId ?? useRascunhos.getState().ultimoTopico ?? targetTopicId);
  const topic = useStudy((s) => s.topics.find((t) => t.id === topicId));
  const subjects = useStudy((s) => s.subjects);
  const [newTopicOpen, setNewTopicOpen] = useState(false);
  const [fechando, setFechando] = useState(false);
  const [lendo, setLendo] = useState(false);
  /** Tópico em que ele escolheu "reler mesmo assim" (vale só pra esse tópico, nesta visita). */
  const [releu, setReleu] = useState<Id | undefined>();
  const [visao, setVisao] = useState<'aula' | 'roadmap'>('aula');
  const ctxChat = useTopicContext(topic);
  const celular = useCelular();
  const [aba, escolherAba] = useAbaQuadro();
  // "Lado a lado" já divide o quadro em dois: aí as anotações descem pra baixo dele.
  const ladoAlado = aba === 'lado' && !celular;
  const notasLargura = useDivisao((s) => s.notasLargura);
  const espera = useEsperaAula(topic);
  const mudarDivisao = useDivisao((s) => s.mudar);
  const notasAntes = useRef(notasLargura);
  const emProva = useRascunhos((s) => !!topic && s.provaAberta === topic.id);
  const [materiaRM, setMateriaRM] = useState<Id | undefined>();
  // Matéria em foco: a escolhida no roadmap, senão a do tópico aberto, senão a primeira.
  const materiaId = materiaRM ?? topic?.subjectId ?? subjects[0]?.id;
  const materia = subjects.find((s) => s.id === materiaId);
  // Revisão vencida volta como PERGUNTA, não como releitura: o quadro espera até ele tentar lembrar.
  const revisaoPrimeiro = !!topic?.lastStudiedAt && !!topic.lesson && isDue(topic.review) && releu !== topic.id;

  // Revisão vencida é puxar da memória de propósito: essa não espera a aula.
  const segurar = !!espera && !revisaoPrimeiro;

  const apagar = () => {
    if (!materia) return;
    const r = resumoDaMateria(materia.id);
    const o = `Apagar a matéria "${materia.name}"?

Vai junto: ${r.topicos} tópico(s) com aulas e anotações, ${r.lousas} lousa(s)${r.temRoadmap ? ' e o roadmap' : ''}.
Não dá pra desfazer (faça um backup em Configurações se tiver dúvida).`;
    if (!confirm(o)) return;
    apagarMateria(materia.id);
    setTopicId(undefined);
    setMateriaRM(undefined);
    toast({ title: `Matéria "${materia.name}" apagada.` });
  };

  const escolher = (id?: Id) => {
    setTopicId(id);
    setMateriaRM(undefined);
    if (id) {
      useRascunhos.getState().lembrarTopico(id);
      useNav.setState({ topicId: id });
    }
  };

  // Se outra aba mandou abrir um tópico específico, segue ela.
  useEffect(() => {
    if (navTopicId) {
      setTopicId(navTopicId);
      useRascunhos.getState().lembrarTopico(navTopicId);
    }
  }, [navTopicId]);

  return (
    <div className="mx-auto max-w-[1500px] space-y-4 p-4">
      {/* Cabeçalho da aula: linha 1 = rótulo + Aula/Roadmap; linha 2 = a fita de matérias (rola de lado);
          linha 3 = próximo tópico à esquerda, o botão do estudo guiado à direita. Nada espreme nada. */}
      <Panel className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="fonte-titulo text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Aula de hoje</span>
          <span className="hidden text-xs text-muted/80 sm:inline">· toque na matéria</span>
          <div role="tablist" aria-label="Ver" className="ml-auto flex rounded border border-line p-0.5">
            {([['aula', 'Aula'], ['roadmap', 'Roadmap']] as const).map(([id, rotulo]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={visao === id}
                onClick={() => setVisao(id)}
                className={cn('chip-toque fonte-titulo rounded px-3 text-[11px] uppercase tracking-widest transition-colors', visao === id ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg')}
              >
                {rotulo}
              </button>
            ))}
          </div>
          {materia && (
            <button type="button" onClick={apagar} aria-label={`Apagar a matéria ${materia.name}`} title="Apagar a matéria inteira: tópicos, lousas e roadmap" className="chip-toque grid place-items-center rounded border border-line px-2 text-muted hover:border-danger hover:text-danger">
              <Trash2 size={14} />
            </button>
          )}
        </div>
        {visao === 'roadmap' && subjects.length > 1 ? (
          <Select value={materiaId ?? ''} onChange={(e) => setMateriaRM(e.target.value || undefined)} className="sm:max-w-[320px]" aria-label="Matéria do roadmap">
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : (
          <div className="grid items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
            <MateriaPicker value={topicId} onChange={escolher} onNovoTopico={() => setNewTopicOpen(true)} />
            {topic && <ComecarFoco topicId={topic.id} />}
          </div>
        )}
        {topic && visao === 'aula' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2 text-[11px] text-muted">
            <span className="truncate">{topicPath(subjects, topic)}</span>
            <Badge>domínio {topic.mastery}%</Badge>
            {topic.lastStudiedAt && (isDue(topic.review) ? <Badge color="var(--color-warn)">revisão vencida</Badge> : <Badge>próxima revisão {formatShort(topic.review.due)}</Badge>)}
          </div>
        )}
      </Panel>

      {topic && <FaixaResgate topicId={topic.id} />}
      <NovidadesNotebook subjectId={materia?.id} />

      {visao === 'roadmap' ? (
        materia ? (
          <RoadmapPanel
            key={materia.id}
            subjectId={materia.id}
            onEstudar={(id) => {
              escolher(id);
              setVisao('aula');
            }}
          />
        ) : (
          <Empty>Crie uma matéria primeiro (botão "+ Novo tópico") pra o professor montar o roadmap dela.</Empty>
        )
      ) : !topic ? (
        <Empty>Escolha um tópico (ou crie um) pra o Prof. A.Ilson preparar o quadro.</Empty>
      ) : emProva ? (
        <>
          {/* Prova "sem olhar": a aula, as anotações e o chat somem até entregar ou desistir. */}
          <Panel>
            <p className="text-sm text-muted">
              A aula, as suas anotações e o chat estão escondidos durante a prova. Ninguém aprende copiando: escreva o que <b className="text-fg">você</b> lembra.
            </p>
          </Panel>
          <ProvaPanel key={`prova-${topic.id}`} topic={topic} ctx={ctxChat} />
        </>
      ) : (
        <>
          {/* Tela dividida: quadro | divisor | anotações. Decide pelo espaço que SOBRA (container),
              não pela tela: com o chat aberto ao lado, as anotações descem antes de espremer o quadro. */}
          <div className="@container">
          <div
            className={cn('flex flex-col gap-4', !ladoAlado && '@5xl:flex-row @5xl:items-start @5xl:gap-1')}
            style={{ '--notas': `${notasLargura}px` } as CSSProperties}
          >
            <div className="min-w-0 flex-1">
            {revisaoPrimeiro ? (
              <section className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded border-4 border-warn/50 bg-panel-2 p-6 text-center">
                <p className="fonte-titulo text-[10px] uppercase tracking-[0.3em] text-warn">Revisão vencida</p>
                <h2 className="text-xl font-bold text-fg">{topic.title}</h2>
                <p className="max-w-md text-sm text-muted">
                  Antes de reler, <b className="text-fg">tenta lembrar</b>. Puxar da memória sozinho é o que fixa; reler dá a sensação de que sabe, mas não treina. São 3 perguntas, uns 5 min.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    variant="primary"
                    onClick={() => {
                      setFechando(true);
                      setTimeout(() => document.getElementById('revisao-relampago')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
                    }}
                  >
                    Começar pela revisão
                  </Button>
                  <Button onClick={() => setReleu(topic.id)}>Reler a aula mesmo assim</Button>
                </div>
              </section>
            ) : (
              <Blackboard key={topic.id} topic={topic} aba={aba} escolherAba={escolherAba} segurar={segurar} />
            )}
            </div>
            {!ladoAlado && (
              <Divisor
                rotulo="Largura das anotações"
                valor={notasLargura}
                min={LIMITES.notas[0]}
                max={LIMITES.notas[1]}
                className="sticky top-[calc(var(--altura-nav)+1rem)] hidden h-[60vh] @5xl:flex"
                aoComecar={() => (notasAntes.current = notasLargura)}
                // As anotações estão à direita: arrastar pra esquerda deixa elas mais largas.
                aoMover={(dx) => mudarDivisao({ notasLargura: notasAntes.current - dx })}
                aoTeclar={(passo) => mudarDivisao({ notasLargura: notasLargura - passo })}
                aoResetar={() => mudarDivisao({ notasLargura: 380 })}
              />
            )}
            <div className={cn('space-y-4', !ladoAlado && '@5xl:w-[var(--notas)] @5xl:shrink-0')}>
              {!revisaoPrimeiro && <NotesPanel topic={topic} />}
              {segurar && (
                <div className="space-y-2 rounded border border-info/60 bg-panel p-3 text-xs" role="status">
                  <p className="fonte-titulo text-[10px] uppercase tracking-[0.25em] text-info">Primeiro a explicação</p>
                  <p className="text-muted">
                    {espera === 'gerando'
                      ? 'O professor está escrevendo a aula. Os exercícios aparecem quando ela estiver no quadro.'
                      : espera === 'semAula'
                        ? 'Peça a aula no quadro. Os exercícios aparecem depois da explicação.'
                        : 'A aula ainda não está no quadro do professor. Os exercícios aparecem junto com ela.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {espera === 'fora' && aba === 'livre' && (
                      <Button className="px-2 py-1 text-[10px]" variant="primary" onClick={() => escolherAba('prof')}>
                        Abrir o quadro do professor
                      </Button>
                    )}
                    <Button className="px-2 py-1 text-[10px]" onClick={() => useAulaNaTela.getState().liberar(topic.id)}>
                      Já estudei isso, liberar os exercícios
                    </Button>
                  </div>
                </div>
              )}
              <div className={segurar ? 'hidden' : 'space-y-4'}>
              {/* O último passo: fechar a aula com uma revisão curta. Fica recolhido até a pessoa chamar. */}
              <div id="revisao-relampago" className={cn('rounded border bg-panel', revisaoPrimeiro ? 'border-warn' : 'border-line')}>
                <button type="button" onClick={() => setFechando((v) => !v)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left" aria-expanded={fechando}>
                  <span>
                    <span className="fonte-titulo block text-[10px] uppercase tracking-[0.25em] text-accent">Fechar a aula</span>
                    <span className="text-xs text-muted">Revisão relâmpago: 3 perguntas, uns 5 min. Fixa o que você acabou de ver.</span>
                  </span>
                  <span className="text-accent">{fechando ? '−' : '+'}</span>
                </button>
                {/* Mantém montado (escondido) pra revisão em andamento não se perder ao recolher. */}
                <div className={fechando ? 'border-t border-line p-2' : 'hidden'}>
                  <RevisaoGuiada key={`revisao-${topic.id}`} topic={topic} compacto />
                </div>
              </div>
              {/* Treino de interpretação: a maior dificuldade dele (24/11/2026). Ler, não resolver. */}
              <div className="rounded border border-line bg-panel">
                <button type="button" onClick={() => setLendo((v) => !v)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left" aria-expanded={lendo}>
                  <span>
                    <span className="fonte-titulo block text-[10px] uppercase tracking-[0.25em] text-accent">O que essa questão pede?</span>
                    <span className="text-xs text-muted">Treino de interpretação: ler o enunciado sem resolver. Uns 3 min.</span>
                  </span>
                  <span className="text-accent">{lendo ? '−' : '+'}</span>
                </button>
                <div className={lendo ? 'border-t border-line p-3' : 'hidden'}>
                  <TreinoLeitura topic={topic} ctx={ctxChat} />
                </div>
              </div>
              </div>
            </div>
          </div>
          </div>
          <div data-tour="prova" className={segurar ? 'hidden' : undefined}>
            <ProvaPanel key={`prova-${topic.id}`} topic={topic} ctx={ctxChat} />
          </div>
        </>
      )}

      {visao === 'aula' && topic && !emProva && !revisaoPrimeiro && <ChatProfessor key={topic.id} topic={topic} ctx={ctxChat} />}
      <TopicModal open={newTopicOpen} onClose={() => setNewTopicOpen(false)} onCreated={escolher} />
    </div>
  );
}

/**
 * Desenha a aula salva do tópico (segunda chamada). Lê a aula mais nova do store na hora de gravar,
 * pra não atropelar o que você editou enquanto ele desenhava. Falha do desenho não derruba a aula.
 */
async function desenharNaAula(ctx: TopicContext, topicId: Id, signal: AbortSignal): Promise<boolean> {
  const atual = () => useStudy.getState().topics.find((t) => t.id === topicId)?.lesson;
  const l = atual();
  if (!l) return false;
  let cena: Lesson['cena'];
  try {
    cena = await gerarCena(ctx, l, signal);
  } catch (e) {
    if (signal.aborted) throw e;
    return false;
  }
  const agora = atual();
  if (!cena || !agora) return false;
  useStudy.getState().setLesson(topicId, { ...agora, cena, generatedAt: new Date().toISOString() });
  return true;
}

function Blackboard({ topic, aba, escolherAba, segurar }: { topic: Topic; aba: AbaQuadro; escolherAba: (id: AbaQuadro) => void; segurar: boolean }) {
  const ctx = useTopicContext(topic);
  const aiOn = useIALigada();
  // A aula roda como tarefa: trocar de aba não cancela, o resultado é gravado quando chega.
  const chave = `aula:${topic.id}`;
  const { rodando: loading, erro: error } = useTarefa(chave);
  const [editing, setEditing] = useState(false);
  const lesson = topic.lesson;
  const baseGuardada = useBases((s) => s.bases.find((b) => b.topicId === topic.id));

  // A escolha do quadro fica guardada neste aparelho (no celular, "lado a lado" não cabe: vira o do professor).
  const celular = useCelular();
  const abaVisivel = celular && aba === 'lado' ? 'prof' : aba;
  // Lado a lado com divisor: quanto do espaço fica com o quadro do professor.
  const proporcao = useDivisao((s) => s.ladoProporcao);
  const mudarDivisao = useDivisao((s) => s.mudar);
  const ladoRef = useRef<HTMLDivElement>(null);
  const proporcaoAntes = useRef(proporcao);
  const larguraLado = () => ladoRef.current?.getBoundingClientRect().width || 1;
  const emAndamento = !!lesson && !lesson.concluidaEm && (Object.values(lesson.progresso ?? {}).some(Boolean) || !!lesson.minis?.some((m) => m.ok));
  const [pedindo, setPedindo] = useState(false);
  const [pedido, setPedido] = useState('');
  /**
   * Sem pedido: aula do zero (progresso dos passos recomeça). Com pedido ("mais curto", "foca em X"):
   * a aula atual é a base, e o progresso fica. O que foi montado junto no chat sempre fica.
   */
  const [chute, setChute] = useState('');
  const generate = (comPedido?: string, comChute?: string) => {
    const p = comPedido?.trim();
    const ch = comChute?.trim();
    // O chute fica no diário: dá pra comparar depois com o que a aula ensinou.
    if (ch) useStudy.getState().addDiario(topic.id, { tipo: 'conceito', original: `Chute antes da aula: ${ch}` });
    if (ch) treinar('raciocinio');
    setChute('');
    if (!p && emAndamento && !window.confirm('Você está no meio desta aula. Reescrever do zero apaga o progresso dos passos e dos minidesafios (as suas anotações e o que vocês montaram junto ficam). Continuar?')) return;
    const c = ctx!;
    setPedindo(false);
    setPedido('');
    void rodarTarefa(chave, { rotulo: p ? `Professor reescrevendo ${topic.title}: ${p.slice(0, 30)}` : `Professor preparando a aula de ${topic.title}`, aba: 'professor', topicId: topic.id, avisarPronto: `Aula de ${topic.title} pronta` }, async (signal) => {
      const antes = useStudy.getState().topics.find((t) => t.id === topic.id)?.lesson;
      const nova = await generateLesson(c, signal, p && antes ? { pedido: p, aulaAtual: antes } : undefined, ch);
      const agora = useStudy.getState().topics.find((t) => t.id === topic.id)?.lesson;
      const l = { ...nova, ...(agora?.extras?.length ? { extras: agora.extras } : {}), ...(p && agora ? { progresso: agora.progresso, minis: agora.minis?.length ? agora.minis : nova.minis } : {}) };
      // O texto entra já: se o desenho falhar ou for cancelado, a aula não se perde.
      useStudy.getState().setLesson(topic.id, l);
      // A aula nova já usa os slides novos: o selo "material novo" sai.
      useStudy.getState().updateTopic(topic.id, { materialNovo: undefined });
      await desenharNaAula(c, topic.id, signal);
    });
  };
  /** Mesmo conteúdo, outro jeito de desenhar: entra ao lado, sem apagar o que já está no quadro. */
  const redesenhar = () => {
    const c = ctx!;
    void rodarTarefa(chave, { rotulo: `Professor redesenhando ${topic.title}`, aba: 'professor', topicId: topic.id }, async (signal) => {
      const ok = await desenharNaAula(c, topic.id, signal);
      if (!ok) throw new Error('o professor não conseguiu desenhar de outro jeito agora, tente de novo');
    });
  };

  return (
    <section data-tour="quadro" className="@container min-w-0 rounded border-4 border-line bg-panel-2 p-3 shadow-[inset_0_0_60px_rgba(0,0,0,0.6)] md:p-5">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-3">
          <Orbe estado={loading ? 'thinking' : 'idle'} tamanho={64} />
          <div>
            <p className="fonte-titulo text-[10px] uppercase tracking-[0.3em] text-muted">Quadro do Prof. A.Ilson</p>
            <h2 className="text-xl font-bold text-fg">{topic.title}</h2>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPedindo((v) => !v)} disabled={!aiOn || loading} title={aiOn ? '' : 'Ative a IA nas configurações'}>
            <Sparkles size={14} /> {loading ? 'Escrevendo…' : lesson ? 'Reescrever com IA' : 'Gerar aula com IA'}
          </Button>
          {lesson && (
            <Button onClick={redesenhar} disabled={!aiOn || loading} title="Mesmo conteúdo, desenhado de outro jeito">
              <Shapes size={14} /> Desenhar de outro jeito
            </Button>
          )}
          <Button onClick={() => setEditing(true)}>
            <PenLine size={14} /> {lesson ? 'Editar' : 'Escrever eu mesmo'}
          </Button>
          {aiOn && <BotaoTraveiBase topicId={topic.id} />}
        </div>
      </header>

      <ErrorNote error={error} />

      {pedindo && !lesson && !loading && (
        <form
          className="mb-3 space-y-2 rounded border border-info/50 bg-info/5 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            generate(undefined, chute);
          }}
        >
          <p className="text-sm text-fg">
            Antes da aula, um chute: <b>o que você acha que é {topic.title}?</b>
          </p>
          <p className="text-[11px] text-muted">1 frase, do seu jeito. Errar aqui é ótimo: o professor começa a aula pelo seu chute, e ver onde errou fixa mais do que só ler.</p>
          <input value={chute} onChange={(e) => setChute(e.target.value)} autoFocus placeholder="acho que é…" className="w-full rounded border border-line bg-bg px-2 py-1.5 text-sm text-fg" />
          <div className="flex flex-wrap gap-1.5">
            {['Não faço ideia', 'Já ouvi falar, mas não sei explicar', 'Acho que sei, quero conferir'].map((a) => (
              <button key={a} type="button" onClick={() => setChute(a)} className="rounded border border-line px-2 py-1 text-[11px] text-muted hover:border-info hover:text-info">
                {a}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-muted">"Não faço ideia" também vale: o professor começa do zero, sem supor nada.</p>
          <div className="flex gap-2">
            <Button variant="primary" type="submit" disabled={!chute.trim()}>
              <Sparkles size={14} /> Chutei, gera a aula
            </Button>
            <Button onClick={() => generate()}>Pular o chute</Button>
          </div>
        </form>
      )}

      {pedindo && lesson && !loading && (
        <form
          className="mb-3 space-y-2 rounded border border-accent/50 bg-accent/5 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (pedido.trim()) generate(pedido);
          }}
        >
          <p className="text-xs text-fg">O que mudar na aula? O professor parte desta aula e mexe só no que você pedir (o seu progresso fica).</p>
          <div className="flex flex-wrap gap-1.5">
            {['Mais fácil', 'Mais curta', 'Com mais exemplos', 'Mais desenho, menos texto'].map((a) => (
              <button key={a} type="button" onClick={() => generate(a)} className="rounded border border-line px-2 py-1 text-[11px] hover:border-accent hover:text-accent">
                {a}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder='ex.: "foca em probabilidade condicional"' className="min-w-0 flex-1 rounded border border-line bg-bg px-2 py-1.5 text-sm text-fg" />
            <Button variant="primary" type="submit" disabled={!pedido.trim()}>
              Reescrever
            </Button>
          </div>
          <button type="button" onClick={() => generate()} className="text-[11px] text-muted underline hover:text-fg">
            ou reescrever do zero
          </button>
        </form>
      )}

      {lesson && !!topic.materialNovo?.length && !loading && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-info/60 bg-info/5 p-2 text-xs">
          <span className="rounded bg-info/20 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-info">material novo</span>
          <span className="min-w-0 flex-1 text-muted">Chegou slide sobre isto: {topic.materialNovo.join(', ')}.</span>
          <Button className="px-2 py-1 text-[10px]" onClick={() => generate(`Acrescente o que o slide novo traz (${topic.materialNovo!.join(', ')}), usando ele como fonte`)} disabled={!aiOn}>
            <Sparkles size={12} /> Atualizar a aula com ele
          </Button>
        </div>
      )}

      {baseGuardada && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-info/60 bg-info/5 p-2 text-xs">
          <span className="min-w-0 flex-1 text-muted">
            Você travou nesta base em {new Date(baseGuardada.criadaEm).toLocaleDateString('pt-BR')}
            {baseGuardada.deTopico ? ` (na aula de ${baseGuardada.deTopico})` : ''}. A explicação desenhada ficou guardada.
          </span>
          <Button className="px-2 py-1 text-[10px]" onClick={() => useGavetaBase.getState().abrir({ baseId: baseGuardada.id })}>
            Rever desenhado
          </Button>
        </div>
      )}

      {!lesson && (
        <p className="mb-3 text-sm text-muted">
          {aiOn ? 'Peça a aula: o professor desenha no quadro (e lê suas anotações e seu histórico). O quadro já é seu pra anotar.' : 'Sem IA: escreva a aula você mesmo, ou conecte um modelo. O quadro já é seu pra anotar.'}
        </p>
      )}
      {lesson && ctx && <ProgressoAula topic={topic} lesson={lesson} ctx={ctx} segurar={segurar} />}

      <div className="mb-2 flex flex-wrap gap-1.5">
        {(
          [
            ['prof', 'Quadro do professor'],
            ['livre', 'Meu quadro livre'],
            ...(celular ? [] : ([['lado', 'Lado a lado']] as const)),
          ] as const
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            title={id === 'lado' ? 'A aula do professor e o seu quadro juntos: escreva do seu jeito enquanto vê a aula' : undefined}
            onClick={() => escolherAba(id)}
            className={cn('fonte-titulo rounded border px-3 py-1 text-[10px] uppercase tracking-widest', aba === id ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-fg')}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {/* Só o quadro visível monta (Excalidraw escondido abre em branco). O desenho de cada um fica salvo.
          "Lado a lado" (Hugo, 14/11): a aula e o quadro dele juntos, pra escrever do jeito dele enquanto vê. */}
      {abaVisivel === 'lado' ? (
        // Divisor no meio: arrasta pra dar mais espaço pra aula ou pro seu quadro. Estreito demais, um embaixo do outro.
        <div ref={ladoRef} className="flex flex-col gap-2 @2xl:flex-row @2xl:gap-0" style={{ '--lado': `${proporcao * 100}%` } as CSSProperties}>
          <div className="min-w-0 @2xl:w-[calc(var(--lado)-6px)] @2xl:shrink-0">
            <QuadroProfessor topic={topic} lesson={lesson} />
          </div>
          <Divisor
            rotulo="Divisão entre o quadro do professor e o seu"
            valor={proporcao * 100}
            min={LIMITES.lado[0] * 100}
            max={LIMITES.lado[1] * 100}
            className="hidden self-stretch @2xl:flex"
            aoComecar={() => (proporcaoAntes.current = proporcao)}
            aoMover={(dx) => mudarDivisao({ ladoProporcao: proporcaoAntes.current + dx / larguraLado() })}
            aoTeclar={(passo) => mudarDivisao({ ladoProporcao: proporcao + passo / larguraLado() })}
            aoResetar={() => mudarDivisao({ ladoProporcao: 0.5 })}
          />
          <div className="min-w-0 flex-1">
            <QuadroLivre topic={topic} />
          </div>
        </div>
      ) : abaVisivel === 'prof' ? (
        <QuadroProfessor topic={topic} lesson={lesson} />
      ) : (
        <QuadroLivre topic={topic} />
      )}
      {abaVisivel !== 'livre' && lesson && <TermometroAula topic={topic} lesson={lesson} />}
      {lesson && !!lesson.extras?.length && <MontadoJunto topic={topic} lesson={lesson} />}
      {lesson && !!lesson.citacoes?.length && <DeOndeVeio lesson={lesson} />}
      {lesson && <VideosProfessor topic={topic} lesson={lesson} />}

      <LessonEditor key={lesson?.generatedAt ?? 'new'} open={editing} onClose={() => setEditing(false)} topic={topic} />
    </section>
  );
}

const SELO_CITACAO: Record<NonNullable<NonNullable<Lesson['citacoes']>[number]['conferida']>, { rotulo: string; cor: string; dica: string }> = {
  exata: { rotulo: '✓ conferido no slide', cor: 'text-accent border-accent/50', dica: 'O app achou este trecho, igual, no texto do slide.' },
  parecida: { rotulo: '≈ quase igual', cor: 'text-info border-info/50', dica: 'O app achou quase igual (o PDF às vezes quebra as palavras).' },
  'nao-achei': { rotulo: '⚠ não achei no slide', cor: 'text-warn border-warn/60', dica: 'Este trecho NÃO está no slide: pode ser invenção do professor. Confira antes de estudar por isso.' },
  'sem-slide': { rotulo: '⚠ slide desconhecido', cor: 'text-warn border-warn/60', dica: 'O app não tem um slide com esse nome nesta matéria.' },
};

/** "De onde veio": cada coisa que a aula tirou dos slides, com o trecho e se o app conferiu. */
function DeOndeVeio({ lesson }: { lesson: Lesson }) {
  const cs = lesson.citacoes ?? [];
  const suspeitas = cs.filter((c) => c.conferida === 'nao-achei' || c.conferida === 'sem-slide').length;
  return (
    <div className="mt-4 space-y-2">
      <p className="fonte-titulo text-[10px] uppercase tracking-[0.25em] text-accent">
        De onde veio ({cs.length}){suspeitas > 0 && <span className="ml-2 text-warn">· {suspeitas} sem conferir</span>}
      </p>
      {cs.map((c, i) => {
        const selo = SELO_CITACAO[c.conferida ?? 'sem-slide'];
        return (
          <div key={i} className="rounded border border-line bg-panel p-3 text-sm">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-bold text-fg">{c.slide}</span>
              <span className={cn('rounded border px-1.5 py-0.5', selo.cor)} title={selo.dica}>
                {selo.rotulo}
              </span>
              {c.usei && <span className="text-muted">· {c.usei}</span>}
            </div>
            <p className="border-l-2 border-line pl-2 text-xs italic leading-relaxed text-muted">"{c.trecho}"</p>
            {(c.conferida === 'nao-achei' || c.conferida === 'sem-slide') && <p className="mt-1 text-[11px] text-warn">{selo.dica}</p>}
          </div>
        );
      })}
    </div>
  );
}

/** O que o aluno montou junto com o professor no chat ("Pôr na aula"): parte da aula, embaixo do quadro. */
function MontadoJunto({ topic, lesson }: { topic: Topic; lesson: Lesson }) {
  return (
    <div className="mt-4 space-y-2">
      <p className="fonte-titulo text-[10px] uppercase tracking-[0.25em] text-accent">Montado junto ({lesson.extras!.length})</p>
      {lesson.extras!.map((e) => (
        <div key={e.id} className="rounded border border-line bg-panel p-3 text-sm">
          <div className="mb-1 flex items-start gap-2">
            <p className="min-w-0 flex-1 text-[11px] text-muted">
              você pediu: <span className="text-fg">{e.de}</span>
            </p>
            {e.cena && (
              <button type="button" onClick={() => useRascunhos.getState().porNoQuadro(topic.id, e.de.slice(0, 60), e.cena!)} className="flex shrink-0 items-center gap-1 text-[10px] text-accent hover:underline" title="Desenhar no quadro do professor">
                <Shapes size={11} /> Pôr no quadro
              </button>
            )}
            <button type="button" onClick={() => confirm('Tirar este pedaço da aula?') && tirarDaAula(topic.id, e.id)} className="shrink-0 text-muted hover:text-danger" title="Tirar da aula">
              <Trash2 size={12} />
            </button>
          </div>
          <p className="whitespace-pre-wrap leading-relaxed text-fg">{e.texto}</p>
        </div>
      ))}
    </div>
  );
}

/** Edição manual: cada lista é uma linha por item. */
function LessonEditor({ open, onClose, topic }: { open: boolean; onClose: () => void; topic: Topic }) {
  const setLesson = useStudy((s) => s.setLesson);
  const l = topic.lesson;
  const [explanation, setExplanation] = useState(l?.explanation ?? '');
  const [keyPoints, setKeyPoints] = useState(l?.keyPoints.join('\n') ?? '');
  const [videos, setVideos] = useState(l?.videoSearches.join('\n') ?? topic.title);
  const [where, setWhere] = useState(l?.whereToResearch.join('\n') ?? '');
  const [tips, setTips] = useState(l?.tips.join('\n') ?? '');
  const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

  const save = () => {
    setLesson(topic.id, {
      ...(l ? { progresso: l.progresso, minis: l.minis, extras: l.extras } : {}),
      explanation,
      keyPoints: lines(keyPoints),
      videoSearches: lines(videos),
      whereToResearch: lines(where),
      tips: lines(tips),
      generatedAt: new Date().toISOString(),
      source: 'manual',
    });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Escrever no quadro" wide>
      <div className="space-y-3">
        <label className="block">
          <Label>Explicação</Label>
          <Textarea rows={6} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block">
            <Label>Pontos-chave (um por linha)</Label>
            <Textarea rows={4} value={keyPoints} onChange={(e) => setKeyPoints(e.target.value)} />
          </label>
          <label className="block">
            <Label>Buscas no YouTube (uma por linha)</Label>
            <Textarea rows={4} value={videos} onChange={(e) => setVideos(e.target.value)} />
          </label>
          <label className="block">
            <Label>Onde pesquisar</Label>
            <Textarea rows={4} value={where} onChange={(e) => setWhere(e.target.value)} />
          </label>
          <label className="block">
            <Label>Dicas</Label>
            <Textarea rows={4} value={tips} onChange={(e) => setTips(e.target.value)} />
          </label>
        </div>
        <Button variant="primary" className="w-full" onClick={save}>
          Salvar no quadro
        </Button>
      </div>
    </Modal>
  );
}

const FRASES_DIARIO = ['Assisti e entendi que', 'Não estava entendendo', 'Tentei ler, mas', 'Acho que consegui pegar'];

function NotesPanel({ topic }: { topic: Topic }) {
  const updateTopic = useStudy((s) => s.updateTopic);
  const subject = useStudy((s) => s.subjects.find((x) => x.id === topic.subjectId));
  const parent = useStudy((s) => s.topics.find((x) => x.id === topic.parentId));
  const [saving, setSaving] = useState(false);

  const toObsidian = async () => {
    setSaving(true);
    try {
      const path = await exportTopic(topic, subject, parent);
      toast({ title: 'Salvo no Obsidian', description: path, variant: 'success' });
    } catch (e) {
      toast({ title: 'Não salvou no Obsidian', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Minhas anotações (diário)"
      actions={
        <Button className="px-2 py-1 text-[10px]" onClick={toObsidian} disabled={saving}>
          <FileDown size={12} /> Obsidian
        </Button>
      }
      className="flex flex-col"
    >
      <p className="mb-2 text-xs leading-relaxed text-muted">
        Este é o seu diário de estudo: escreva <b className="text-fg">o que está fazendo e como está pensando</b>. O professor lê pra te conhecer e te ajudar. Não é a matéria: ele não aprende nem ensina a partir daqui.
      </p>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {FRASES_DIARIO.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => updateTopic(topic.id, { notes: `${topic.notes.trim() ? `${topic.notes.trimEnd()}\n\n` : ''}${f} ` })}
            className="rounded border border-line px-2 py-1 text-[10px] text-muted hover:border-accent hover:text-fg"
          >
            {f}…
          </button>
        ))}
      </div>
      <Textarea
        value={topic.notes}
        onChange={(e) => updateTopic(topic.id, { notes: e.target.value })}
        placeholder={
          'Assisti o vídeo no YouTube e entendi que o x do plano cartesiano é a linha deitada e o y a em pé.\n\nNão estava entendendo como uso número negativo.\n\nTentei ler o artigo, mas não está entrando na cabeça.\n\nAcho que consegui pegar o conceito: posso trocar o x por qualquer número (só os do enunciado).'
        }
        className="min-h-[280px] flex-1 font-mono text-[13px]"
      />
      <p className="mt-2 text-[10px] text-muted">Salva sozinho. Pelo menos umas 2 linhas completam o passo "escrever" da aula.</p>
    </Panel>
  );
}
