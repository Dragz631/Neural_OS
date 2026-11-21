import { CalendarDays, Check, Zap } from 'lucide-react';
import { KIND_META, useToday } from '../../hooks/useToday';
import { useNav } from '../../store/nav';
import { useStudy } from '../../store/study';
import { Button, Empty, Panel, ProgressBar } from '../../components/ui';
import { cn } from '../../lib/utils';

/** MISSÕES_DE_HOJE // o plano do dia (já ajustado pela energia) + revisões vencidas. */
export function MissoesHoje() {
  const { missions, checkin, weekStart, dayIdx } = useToday();
  const togglePlanItem = useStudy((s) => s.togglePlanItem);
  const go = useNav((s) => s.go);
  const cansado = checkin?.energy === 1;
  const feitas = missions.filter((m) => m.done).length;
  const total = missions.reduce((s, m) => s + m.minutes, 0);

  return (
    <Panel
      title="Missões_de_hoje // estudo & xp"
      actions={
        <>
          {checkin?.chegadaEm && (
            <span className={cn('rounded border px-2 py-1 text-[10px]', cansado ? 'border-warn text-warn' : 'border-line text-muted')} title="Vem do Cheguei">
              {cansado ? `Modo mini · ${checkin.chegadaEm}` : `Chegou ${checkin.chegadaEm}`}
            </span>
          )}
          <Button onClick={() => go('horario')} className="px-2 py-1 text-[10px]" title="Ver a semana no Molda-Horário">
            <CalendarDays size={12} />
          </Button>
        </>
      }
    >
      {missions.length === 0 ? (
        <Empty>
          Nada planejado pra hoje e nenhuma revisão vencida.
          <br />
          Planeje a semana no <b>Molda-Horário</b> ou siga o Próximo passo.
        </Empty>
      ) : (
        <>
          <div className="mb-3">
            <div className="mb-1 flex justify-between text-[10px] uppercase tracking-widest text-muted">
              <span>
                {feitas}/{missions.length} feitas
              </span>
              <span>{total} min no total</span>
            </div>
            <ProgressBar value={(feitas / missions.length) * 100} />
          </div>
          <ul className="space-y-2">
            {missions.map((m) => {
              const doPlano = !m.fromReview && !m.id.startsWith('mini_');
              return (
                <li key={m.id} className={cn('flex items-center gap-3 rounded border border-line bg-bg p-2.5', m.done && 'opacity-50')}>
                  <button
                    type="button"
                    disabled={!doPlano}
                    onClick={() => togglePlanItem(weekStart, dayIdx, m.id)}
                    className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded border', m.done ? 'border-accent bg-accent text-on-accent' : 'border-line', !doPlano && 'opacity-30')}
                    aria-label="Marcar como feito"
                    title={doPlano ? 'Marcar como feito' : 'Revisões concluem quando você se avalia'}
                  >
                    {m.done && <Check size={12} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={cn('truncate text-sm', m.done && 'line-through')}>{m.title}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted">
                      {KIND_META[m.kind].label} · {m.minutes} min {m.shortened && '· versão curta'}
                    </div>
                  </div>
                  <span className="hidden items-center gap-0.5 text-[10px] text-accent sm:flex">
                    <Zap size={10} />+{Math.max(5, m.minutes * 2)}
                  </span>
                  <Button className="px-2 py-1 text-[10px]" onClick={() => go(KIND_META[m.kind].tab, m.topicId)}>
                    Ir
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}
