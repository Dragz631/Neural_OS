import { useMemo, useState, type ReactNode } from 'react';
import { CalendarCheck } from 'lucide-react';
import { addDays, formatShort, WEEKDAYS } from '../../domain/dates';
import { ATRAPALHOU, JEITO, TEMPOS, type PlanoDomingo, type TempoDia } from '../../domain/domingo';
import { opcoesDeMaterias, semanaGuiada } from '../../lib/semanaGuiada';
import { useDomingo } from '../../store/domingo';
import { useStudy } from '../../store/study';
import { Button, Input, Panel } from '../../components/ui';
import { cn } from '../../lib/utils';

// Planejar a semana (domingo guiado): um painel só, de cima pra baixo. Matérias, tempo de
// cada dia e 4 perguntas que vão pro professor. Embaixo, a semana como vai ficar.

const TEMPO_PADRAO: TempoDia[] = [45, 45, 45, 45, 45, 20, 0];

function Opcao({ ligada, onClick, children, title }: { ligada: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={ligada}
      onClick={onClick}
      className={cn('rounded border px-2 py-1 text-[11px] transition', ligada ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-fg')}
    >
      {children}
    </button>
  );
}

const alternar = (lista: string[], x: string) => (lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x]);

export function PlanejarSemana({ weekStart }: { weekStart: string }) {
  const salvo = useDomingo((s) => s.semanas[weekStart]);
  const temPlano = useStudy((s) => (s.plans[weekStart]?.days ?? []).some((d) => d.length > 0));
  const opcoes = useMemo(() => opcoesDeMaterias(), []);
  const [aberto, setAberto] = useState(false);
  const [escolhidas, setEscolhidas] = useState<string[]>(() => salvo?.materias.map((m) => m.subjectId) ?? opcoes.filter((o) => o.peso >= 2).map((o) => o.subject.id).concat(opcoes.length && !opcoes.some((o) => o.peso >= 2) ? [opcoes[0].subject.id] : []));
  const [tempos, setTempos] = useState<TempoDia[]>(() => salvo?.tempos ?? TEMPO_PADRAO);
  const [nebuloso, setNebuloso] = useState(salvo?.respostas.nebuloso ?? '');
  const [atrapalhou, setAtrapalhou] = useState<string[]>(salvo?.respostas.atrapalhou ?? []);
  const [meta, setMeta] = useState(salvo?.respostas.meta ?? '');
  const [jeito, setJeito] = useState<string[]>(salvo?.respostas.jeito ?? []);
  const [gravado, setGravado] = useState(false);

  const plano: PlanoDomingo = {
    weekStart,
    respostas: { nebuloso, atrapalhou, meta, jeito },
    materias: opcoes.filter((o) => escolhidas.includes(o.subject.id)).map((o) => ({ subjectId: o.subject.id, nome: o.subject.name, peso: o.peso })),
    tempos,
    em: new Date().toISOString(),
  };
  const previa = aberto ? semanaGuiada(plano, false) : undefined;

  const gravar = () => {
    if (temPlano && !confirm('Essa semana já tem estudo marcado. Trocar pelo plano novo? (aulas e prazos da faculdade não mudam)')) return;
    semanaGuiada(plano, true);
    setGravado(true);
  };

  if (!aberto)
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex w-full items-center gap-2 rounded border border-accent/40 bg-accent/5 px-3 py-2 text-left text-xs text-fg hover:border-accent"
      >
        <CalendarCheck size={14} className="text-accent" />
        <span className="flex-1">
          <b>Planejar a semana de {formatShort(weekStart)}</b> · 2 minutos: escolhe as matérias, o tempo de cada dia, e a semana sai montada.
        </span>
        {salvo && <span className="text-[10px] text-muted">já planejada</span>}
      </button>
    );

  return (
    <Panel title={`Planejar a semana de ${formatShort(weekStart)}`} actions={<Button className="px-2 py-1 text-[10px]" onClick={() => setAberto(false)}>Fechar</Button>}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <section>
            <h3 className="mb-1.5 text-[10px] uppercase tracking-widest text-muted">1 · Matérias da semana</h3>
            {opcoes.length === 0 ? (
              <p className="text-xs text-muted">Nenhuma matéria com tópico pra estudar ainda.</p>
            ) : (
              <ul className="space-y-1">
                {opcoes.map((o) => (
                  <li key={o.subject.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded border border-line px-2 py-1.5 text-xs hover:border-accent/60">
                      <input type="checkbox" checked={escolhidas.includes(o.subject.id)} onChange={() => setEscolhidas((l) => alternar(l, o.subject.id))} className="accent-[var(--color-accent)]" />
                      <span className="flex-1 text-fg">{o.subject.name}</span>
                      <span className={cn('text-[10px]', o.peso === 3 ? 'font-bold text-warn' : 'text-muted')}>{o.porque}</span>
                      <span className="text-[10px] text-muted">{o.faltam} pra provar</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1 text-[10px] text-muted">Prova perto aparece mais vezes na semana. Cada matéria segue a ordem da trilha dela.</p>
          </section>

          <section>
            <h3 className="mb-1.5 text-[10px] uppercase tracking-widest text-muted">2 · Quanto tempo você tem em cada dia</h3>
            <div className="space-y-1">
              {WEEKDAYS.slice(0, 6).map((nome, i) => (
                <div key={nome} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-20 text-xs text-fg">
                    {nome} <span className="text-[10px] text-muted">{formatShort(addDays(weekStart, i))}</span>
                  </span>
                  {TEMPOS.map((t) => (
                    <Opcao key={t.valor} ligada={tempos[i] === t.valor} onClick={() => setTempos((l) => l.map((x, j) => (j === i ? t.valor : x)))} title={t.valor ? `${t.valor} min` : 'sem estudo'}>
                      {t.nome}
                    </Opcao>
                  ))}
                </div>
              ))}
              <p className="text-[10px] text-muted">Domingo fica pra revisar e planejar.</p>
            </div>
          </section>
        </div>

        <div className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-[10px] uppercase tracking-widest text-muted">3 · Pro professor (ele lê isso a semana toda)</h3>
            <label className="block text-xs text-fg">
              Que assunto ainda tá nebuloso pra você?
              <Input className="mt-1" value={nebuloso} onChange={(e) => setNebuloso(e.target.value)} placeholder="ex.: probabilidade condicional" />
            </label>
            <div className="text-xs text-fg">
              O que mais atrapalhou semana passada?
              <div className="mt-1 flex flex-wrap gap-1">
                {ATRAPALHOU.map((a) => (
                  <Opcao key={a} ligada={atrapalhou.includes(a)} onClick={() => setAtrapalhou((l) => alternar(l, a))}>
                    {a}
                  </Opcao>
                ))}
              </div>
            </div>
            <label className="block text-xs text-fg">
              Até domingo que vem, o que você quer conseguir?
              <Input className="mt-1" value={meta} onChange={(e) => setMeta(e.target.value)} placeholder="ex.: fazer a lista 1 sozinho" />
            </label>
            <div className="text-xs text-fg">
              Como o professor deve pegar com você essa semana?
              <div className="mt-1 flex flex-wrap gap-1">
                {JEITO.map((j) => (
                  <Opcao key={j} ligada={jeito.includes(j)} onClick={() => setJeito((l) => alternar(l, j))}>
                    {j}
                  </Opcao>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      {previa && (
        <section className="mt-5">
          <h3 className="mb-1.5 text-[10px] uppercase tracking-widest text-muted">4 · Como a semana fica</h3>
          <p className="mb-1.5 text-[10px] text-muted">As revisões que vencerem entram sozinhas no dia certo (o tempo delas já está descontado).</p>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {previa.dias.map((itens, i) => (
              <div key={previa.datas[i]} className="rounded border border-line bg-bg p-2 text-[11px]">
                <p className="mb-1 font-bold uppercase text-fg">
                  {WEEKDAYS[i]} <span className="font-normal text-muted">{formatShort(previa.datas[i])}</span>
                </p>
                {itens.length === 0 ? (
                  <p className="text-muted">livre</p>
                ) : (
                  <ul className="space-y-0.5">
                    {itens.map((it) => (
                      <li key={it.id} className="leading-snug text-fg">
                        <span className="text-muted">{it.minutes}′</span> {it.title}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={gravar} disabled={plano.materias.length === 0}>
              Gravar a semana
            </Button>
            {gravado && <span className="text-xs text-accent">Gravada. Ela já aparece abaixo, e o professor já sabe das suas respostas.</span>}
          </div>
        </section>
      )}
    </Panel>
  );
}
