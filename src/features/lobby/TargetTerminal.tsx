import { useState } from 'react';
import { Code2, GraduationCap, Plus, SlidersHorizontal, Sparkles, Target as TargetIcon, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { apagarMateria, resumoDaMateria } from '../../store/apagarMateria';
import { useIALigada } from '../../store/conexoes';
import { toast } from '../../store/toast';
import { montarTrilha } from '../../lib/trilha';
import { useRoadmaps } from '../../store/roadmaps';
import { useTarefa } from '../../store/tarefas';
import { diffDays, formatShort, toLocalDate } from '../../domain/dates';
import type { Priority } from '../../domain/types';
import { useNav } from '../../store/nav';
import { topicPath, useStudy } from '../../store/study';
import { TopicModal, TopicSelect } from '../../components/TopicPicker';
import { NovaMateriaModal } from '../materia/NovaMateriaModal';
import { Badge, Button, Input, Label, Panel, ProgressBar, Select, Textarea } from '../../components/ui';

const PRIORIDADES: Priority[] = ['NORMAL', 'ALTA', 'CRÍTICA'];
const COR_PRIORIDADE: Record<Priority, string> = {
  NORMAL: 'var(--color-muted)',
  ALTA: 'var(--color-warn)',
  CRÍTICA: 'var(--color-danger)',
};

/** TARGET_ATUAL // o que estou aprendendo agora. */
export function TargetTerminal() {
  const subjects = useStudy((s) => s.subjects);
  if (subjects.length === 0) return <Boasvindas />;
  return <Target />;
}

function Target() {
  const target = useStudy((s) => s.target);
  const setTarget = useStudy((s) => s.setTarget);
  const subjects = useStudy((s) => s.subjects);
  const topic = useStudy((s) => s.topics.find((t) => t.id === s.target.topicId));
  const go = useNav((s) => s.go);
  const [calibrando, setCalibrando] = useState(!target.topicId);
  const [topicOpen, setTopicOpen] = useState(false);
  const [novaMateria, setNovaMateria] = useState(false);
  const trilha = useTarefa(topic ? `roadmap:${topic.subjectId}` : undefined);
  const temTrilha = useRoadmaps((s) => !!(topic && s.porMateria[topic.subjectId]));
  const aiOn = useIALigada();
  const materia = subjects.find((s) => s.id === topic?.subjectId);
  const apagar = () => {
    if (!materia) return;
    const r = resumoDaMateria(materia.id);
    if (!confirm(`Apagar a matéria "${materia.name}"?\n\nVai junto: ${r.topicos} tópico(s) com aulas e anotações, ${r.lousas} lousa(s)${r.temRoadmap ? ' e a trilha' : ''}.\nNão dá pra desfazer.`)) return;
    apagarMateria(materia.id);
    setTarget({ ...target, topicId: undefined });
    toast({ title: `Matéria "${materia.name}" apagada.` });
  };
  const prioridade = target.priority ?? 'NORMAL';
  const dias = target.deadline ? diffDays(target.deadline, toLocalDate()) : undefined;

  return (
    <Panel
      accent
      title="Target_atual // foco prioritário"
      actions={
        <Button className="px-2 py-1 text-[10px]" onClick={() => setCalibrando((c) => !c)}>
          <SlidersHorizontal size={12} /> {calibrando ? 'Pronto' : 'Calibrar'}
        </Button>
      }
    >
      {topic && !calibrando ? (
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <TargetIcon size={22} className="mt-1 shrink-0 animate-pulse text-accent" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap gap-2">
                <Badge color={COR_PRIORIDADE[prioridade]}>{prioridade}</Badge>
                {dias !== undefined && (
                  <Badge color={dias <= 2 ? 'var(--color-danger)' : 'var(--color-warn)'}>
                    {dias >= 0 ? `${dias} dia(s) · ${formatShort(target.deadline!)}` : 'prazo passou'}
                  </Badge>
                )}
              </div>
              <h3 className="cursor-blink text-glow text-lg font-bold text-fg">{topic.title}</h3>
              <p className="text-[11px] uppercase tracking-wider text-info">{topicPath(subjects, topic)}</p>
              {target.goal && <p className="mt-1 text-sm text-muted">Pra quê: {target.goal}</p>}
              {target.description && <p className="mt-1 text-sm leading-relaxed">{target.description}</p>}
            </div>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[10px] uppercase tracking-widest text-muted">
              <span>Domínio</span>
              <span>{topic.mastery}%</span>
            </div>
            <ProgressBar value={topic.mastery} />
          </div>
          {!trilha.rodando && !temTrilha && aiOn && <PerguntasDaTrilha key={topic.subjectId} subjectId={topic.subjectId} interesseInicial={topic.title} />}
          {trilha.rodando && <p className="text-xs text-info">O professor está montando a trilha desta matéria (roadmap e primeiros tópicos). Pode continuar usando o app.</p>}
          {!trilha.rodando && trilha.erro && (
            <p className="text-xs text-warn">
              Não consegui montar a trilha: {trilha.erro}{' '}
              <button type="button" className="underline" onClick={() => { trilha.limpar(); montarTrilha(topic.subjectId); }}>
                tentar de novo
              </button>
            </p>
          )}
          {!trilha.rodando && !trilha.erro && temTrilha && <p className="text-[11px] text-muted">Trilha pronta: Prof. A.Ilson → Roadmap.</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => go('professor', topic.id)}>
              <GraduationCap size={14} /> Iniciar sessão no Prof. A.Ilson
            </Button>
            <Button onClick={() => go('sandbox', topic.id)}>
              <Code2 size={14} /> Codar no Sandbox
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Matéria nova: o professor monta o caminho (tópicos + roadmap). Tópico solto não monta nada. */}
          <div className="flex flex-wrap items-center gap-2 rounded border border-accent/50 bg-accent/5 p-2">
            <span className="min-w-0 flex-1 text-xs text-muted">Quer aprender uma matéria nova? Diga qual e o professor monta a trilha.</span>
            <Button variant="primary" onClick={() => setNovaMateria(true)}>
              <Sparkles size={14} /> Quero aprender outra coisa
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <label className="block">
              <Label>O que estou aprendendo</Label>
              <TopicSelect value={target.topicId} onChange={(topicId) => setTarget({ ...target, topicId })} />
            </label>
            <div className="flex items-end">
              <Button onClick={() => setTopicOpen(true)}>
                <Plus size={14} /> Novo tópico
              </Button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_150px_130px]">
            <label className="block">
              <Label>Pra quê? (prova, trabalho...)</Label>
              <Input value={target.goal} onChange={(e) => setTarget({ ...target, goal: e.target.value })} placeholder="Ex.: Prova A1 de POO" />
            </label>
            <label className="block">
              <Label>Prazo</Label>
              <Input type="date" value={target.deadline ?? ''} onChange={(e) => setTarget({ ...target, deadline: e.target.value || undefined })} />
            </label>
            <label className="block">
              <Label>Prioridade</Label>
              <Select value={prioridade} onChange={(e) => setTarget({ ...target, priority: e.target.value as Priority })}>
                {PRIORIDADES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </label>
          </div>
          <label className="block">
            <Label>Descrição (opcional)</Label>
            <Textarea rows={2} value={target.description ?? ''} onChange={(e) => setTarget({ ...target, description: e.target.value || undefined })} />
          </label>
          {materia && (
            <button type="button" onClick={apagar} className="flex items-center gap-1 text-[11px] text-muted hover:text-danger">
              <Trash2 size={12} /> Apagar a matéria "{materia.name}" inteira
            </button>
          )}
        </div>
      )}
      <TopicModal open={topicOpen} onClose={() => setTopicOpen(false)} onCreated={(topicId) => setTarget({ ...target, topicId })} />
      <NovaMateriaModal
        open={novaMateria}
        onClose={() => setNovaMateria(false)}
        onCriada={() => setCalibrando(false)}
      />
    </Panel>
  );
}

/**
 * Antes de montar a trilha, o professor pergunta (Hugo, 12/11/2026: montar sem perguntar deu uma
 * trilha genérica de Geografia). Tudo com atalho: 3 toques e pronto.
 */
export function PerguntasDaTrilha({ subjectId, interesseInicial }: { subjectId: string; interesseInicial: string }) {
  const nome = useStudy((s) => s.subjects.find((x) => x.id === subjectId)?.name ?? '');
  const [objetivo, setObjetivo] = useState('');
  const [sabe, setSabe] = useState('');
  const [interesse, setInteresse] = useState(interesseInicial.toLowerCase() === nome.toLowerCase() ? '' : interesseInicial);
  const chip = (valor: string, atual: string, set: (v: string) => void) => (
    <button key={valor} type="button" onClick={() => set(valor)} className={cn('rounded border px-2 py-1 text-[11px]', atual === valor ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-fg')}>
      {valor}
    </button>
  );
  return (
    <div className="space-y-2 rounded border border-info/60 bg-info/5 p-3">
      <p className="text-sm text-fg">
        <b className="text-info">Antes de montar a sua trilha de {nome}</b>, me conta 3 coisas (é assim que ela fica sua, e não um currículo genérico):
      </p>
      <div className="space-y-1">
        <p className="text-[11px] text-muted">1. Pra que você quer aprender?</p>
        <div className="flex flex-wrap gap-1.5">{['Curiosidade', 'Prova / faculdade', 'Trabalho', 'Viagem / dia a dia'].map((v) => chip(v, objetivo, setObjetivo))}</div>
        <Input value={objetivo} onChange={(e) => setObjetivo(e.target.value)} placeholder="ou diga do seu jeito" className="text-xs" />
      </div>
      <div className="space-y-1">
        <p className="text-[11px] text-muted">2. O que você já sabe?</p>
        <div className="flex flex-wrap gap-1.5">{['Nada, do zero', 'O básico da escola', 'Já estudei, quero aprofundar'].map((v) => chip(v, sabe, setSabe))}</div>
      </div>
      <div className="space-y-1">
        <p className="text-[11px] text-muted">3. O que mais te interessa nisso?</p>
        <Input value={interesse} onChange={(e) => setInteresse(e.target.value)} placeholder="ex.: mapas, países, clima, relevo…" className="text-xs" />
      </div>
      <Button variant="primary" disabled={!objetivo.trim() && !sabe && !interesse.trim()} onClick={() => montarTrilha(subjectId, { conversa: { objetivo: objetivo.trim() || undefined, sabe: sabe || undefined, interesse: interesse.trim() || undefined } })}>
        <Sparkles size={14} /> Montar a minha trilha
      </Button>
    </div>
  );
}

function Boasvindas() {
  const [aberto, setAberto] = useState(false);
  return (
    <Panel accent title="Começar // primeiro passo">
      <div className="space-y-3 text-sm leading-relaxed">
        <p>
          O Neural-OS gira em torno do que <b className="text-accent">você</b> está estudando. Nada vem pronto:
        </p>
        <ol className="list-decimal space-y-1 pl-5 text-muted">
          <li>Diga o que quer aprender (ex.: SQL, C#, Cálculo).</li>
          <li>O professor monta o caminho; você revisa e confirma.</li>
          <li>Siga o Próximo passo. A árvore cresce conforme você aprende.</li>
        </ol>
        <Button variant="primary" onClick={() => setAberto(true)}>
          <Plus size={14} /> O que você quer aprender?
        </Button>
      </div>
      <NovaMateriaModal open={aberto} onClose={() => setAberto(false)} />
    </Panel>
  );
}
