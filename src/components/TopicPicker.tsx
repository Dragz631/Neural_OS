import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import type { Id } from '../domain/types';
import { useStudy } from '../store/study';
import { LANGUAGES, SUBJECT_COLORS } from '../domain/catalog';
import { Button, Input, Label, Modal, Select } from './ui';
import { cn } from '../lib/utils';
import { proximoDaMateria } from '../lib/oQueEstudar';

/** Select de tópico agrupado por matéria (com `subjectId`, só os tópicos dela). */
export function TopicSelect({ value, onChange, allowEmpty, subjectId }: { value?: Id; onChange: (id: Id | undefined) => void; allowEmpty?: string; subjectId?: Id }) {
  const todas = useStudy((s) => s.subjects);
  const subjects = useMemo(() => (subjectId ? todas.filter((x) => x.id === subjectId) : todas), [todas, subjectId]);
  const topics = useStudy((s) => s.topics);
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
      <option value="">{allowEmpty ?? '— escolha um tópico —'}</option>
      {subjects.map((sub) => (
        <optgroup key={sub.id} label={sub.name}>
          {topics
            .filter((t) => t.subjectId === sub.id)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
        </optgroup>
      ))}
    </Select>
  );
}

/**
 * Escolher o que estudar = escolher só a matéria (Hugo, 23/11/2026). O Neural-OS acha o próximo
 * tópico dela (trilha, senão o primeiro não dominado). Escolher tópico na mão fica escondido.
 */
export function MateriaPicker({ value, onChange, onNovoTopico }: { value?: Id; onChange: (id: Id) => void; onNovoTopico?: () => void }) {
  const subjects = useStudy((s) => s.subjects);
  const atual = useStudy((s) => s.topics.find((t) => t.id === value));
  const [porque, setPorque] = useState<{ topicId: Id; texto: string } | undefined>();
  const [aviso, setAviso] = useState<string | undefined>();
  const [manual, setManual] = useState(false);
  const escolher = (subjectId: Id) => {
    const p = proximoDaMateria(subjectId);
    setManual(false);
    if (!p) {
      setPorque(undefined);
      setAviso('Você já provou tudo dessa matéria. Agora é revisar (Próximo passo) ou pedir mais trilha no Roadmap.');
      return;
    }
    setAviso(undefined);
    setPorque({ topicId: p.topicId, texto: p.porque });
    onChange(p.topicId);
  };
  // A matéria ativa sempre à vista na fita (com 7 matérias ela pode estar fora da tela).
  const fita = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fita.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [atual?.subjectId]);
  return (
    <div className="min-w-0 space-y-2">
      {/* Uma fita só, que rola de lado: nunca empurra o resto da tela pra baixo. */}
      <div ref={fita} role="group" aria-label="Matéria" className="fita-chips -mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 py-0.5">
        {subjects.map((s) => {
          const ativa = atual?.subjectId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={ativa}
              title={s.name}
              onClick={() => escolher(s.id)}
              className={cn(
                'chip-toque flex max-w-[20ch] shrink-0 snap-start items-center gap-1.5 rounded border px-2.5 text-xs transition-colors',
                ativa ? 'border-accent bg-accent/10 font-bold text-fg' : 'border-line text-muted hover:border-accent/60 hover:text-fg',
              )}
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="truncate">{s.name}</span>
            </button>
          );
        })}
      </div>
      {aviso ? (
        <p className="text-xs text-warn">{aviso}</p>
      ) : atual ? (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs leading-snug">
          <span className="fonte-titulo text-[11px] uppercase tracking-widest text-accent">&gt; próximo</span>
          <b className="text-fg">{atual.title}</b>
          {porque?.topicId === atual.id && <span className="text-muted">{porque.texto}</span>}
          <button type="button" onClick={() => setManual((m) => !m)} aria-expanded={manual} className="flex items-center gap-1 text-muted underline decoration-dotted underline-offset-4 hover:text-fg">
            trocar tópico <ChevronDown size={12} className={cn('transition-transform', manual && 'rotate-180')} />
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted">Toque na matéria: o professor já sabe onde você parou.</p>
      )}
      {manual && atual && (
        <div className="flex flex-wrap gap-2">
          <div className="min-w-[200px] flex-1">
            <TopicSelect subjectId={atual.subjectId} value={value} onChange={(id) => id && onChange(id)} />
          </div>
          {onNovoTopico && (
            <Button onClick={onNovoTopico}>
              <Plus size={14} /> Novo tópico
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function SubjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const addSubject = useStudy((s) => s.addSubject);
  const count = useStudy((s) => s.subjects.length);
  const [name, setName] = useState('');
  const [language, setLanguage] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addSubject({ name: name.trim(), language, color: SUBJECT_COLORS[count % SUBJECT_COLORS.length] });
    setName('');
    setLanguage('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Nova matéria">
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <Label>Nome</Label>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: C#, Cálculo II, Linguagens Formais" />
        </label>
        <label className="block">
          <Label>Linguagem dos desafios no Sandbox</Label>
          <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="primary" className="w-full">
          Criar matéria
        </Button>
      </form>
    </Modal>
  );
}

/** Formulário pra criar tópico. Devolve o id criado. */
export function TopicModal({
  open,
  onClose,
  onCreated,
  defaultSubjectId,
  defaultParentId,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: Id) => void;
  defaultSubjectId?: Id;
  defaultParentId?: Id;
}) {
  const subjects = useStudy((s) => s.subjects);
  const topics = useStudy((s) => s.topics);
  const addTopic = useStudy((s) => s.addTopic);
  const [subjectId, setSubjectId] = useState<Id>(defaultSubjectId ?? '');
  const [parentId, setParentId] = useState<Id>(defaultParentId ?? '');
  const [title, setTitle] = useState('');
  const [subjectModal, setSubjectModal] = useState(false);

  const effectiveSubject = subjectId || defaultSubjectId || subjects[0]?.id || '';
  const parents = useMemo(() => topics.filter((t) => t.subjectId === effectiveSubject), [topics, effectiveSubject]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !effectiveSubject) return;
    const id = addTopic({ subjectId: effectiveSubject, title, parentId: parentId || undefined });
    setTitle('');
    onCreated?.(id);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Novo tópico">
      {subjects.length === 0 ? (
        <div className="space-y-3 text-sm">
          <p>Primeiro crie uma matéria. Os tópicos ficam dentro dela.</p>
          <Button variant="primary" onClick={() => setSubjectModal(true)}>
            <Plus size={14} /> Criar matéria
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block">
            <Label>Matéria</Label>
            <div className="flex gap-2">
              <Select value={effectiveSubject} onChange={(e) => { setSubjectId(e.target.value); setParentId(''); }}>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Button onClick={() => setSubjectModal(true)} title="Nova matéria">
                <Plus size={14} />
              </Button>
            </div>
          </label>
          <label className="block">
            <Label>O que você vai aprender</Label>
            <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Encapsulamento, Derivadas parciais, AFD" />
          </label>
          <label className="block">
            <Label>Depende de (pré-requisito na árvore)</Label>
            <Select value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">— nenhum (sai direto da matéria) —</option>
              {parents.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="primary" className="w-full">
            Criar tópico
          </Button>
        </form>
      )}
      <SubjectModal open={subjectModal} onClose={() => setSubjectModal(false)} />
    </Modal>
  );
}
