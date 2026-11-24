import { useMemo } from 'react';
import { BookOpen } from 'lucide-react';
import { addDays, formatShort, toLocalDate, weekdayIndex, weekStartOf, WEEKDAYS } from '../../domain/dates';
import { GraficoColunas, type Coluna } from '../../components/graficos/Barras';
import { useToday } from '../../hooks/useToday';
import { useEntregas } from '../../store/entregas';
import { useNav } from '../../store/nav';
import { minutesByDate, topicPath, useStudy } from '../../store/study';
import { Empty } from '../../components/ui';

/** Ritmo real: minutos por dia nas últimas 2 semanas (das sessões) + nota média da semana. */
export function AbaFoco() {
  const sessions = useStudy((s) => s.sessions);
  const minutos = useMemo(() => minutesByDate(sessions), [sessions]);
  const hoje = toLocalDate();
  const inicio = weekStartOf(hoje);
  const notas = sessions.filter((s) => s.date >= inicio && s.score !== undefined).map((s) => s.score!);
  const media = notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length) : undefined;
  const somaDe = (de: string, ate: string) => Object.entries(minutos).reduce((t, [d, m]) => (d >= de && d < ate ? t + m : t), 0);
  const total = somaDe(inicio, addDays(inicio, 7));
  const anterior = somaDe(addDays(inicio, -7), inicio);
  // Duas semanas inteiras (a passada e esta), de segunda a domingo: dá pra comparar dia com dia.
  const colunas: Coluna[] = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(inicio, i - 7);
    const dia = WEEKDAYS[weekdayIndex(d)];
    return { rotulo: dia.slice(0, 3), titulo: `${dia} ${formatShort(d)}`, valor: minutos[d] ?? 0, hoje: d === hoje, divisor: i === 7 };
  });

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_200px]">
      <GraficoColunas colunas={colunas} unidade="min" nomeValor="estudado" />
      <dl className="grid grid-cols-2 content-start gap-3 text-xs md:grid-cols-1">
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-muted">Esta semana</dt>
          <dd className="text-2xl font-bold tabular-nums text-accent">{(total / 60).toFixed(1)} h</dd>
          <dd className="text-[11px] text-muted">
            semana passada: {(anterior / 60).toFixed(1)} h
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-muted">Nota média</dt>
          <dd className="text-2xl font-bold tabular-nums text-fg">{media ?? '—'}</dd>
          <dd className="text-[11px] text-muted">{notas.length ? `${notas.length} avaliação(ões) nesta semana` : 'nenhuma prova nesta semana'}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Sincronia: o quanto você está em dia (missões de hoje, revisões e entregas). */
export function AbaSync() {
  const { missions, due } = useToday();
  const entregas = useEntregas((s) => s.lista);
  const topics = useStudy((s) => s.topics);
  const hoje = toLocalDate();
  const atrasadas = entregas.filter((e) => e.status !== 'entregue' && e.prazo && e.prazo < hoje).length;
  const estudados = topics.filter((t) => t.lastStudiedAt).length;
  const partes = [
    { nome: 'Missões de hoje', valor: missions.length ? missions.filter((m) => m.done).length / missions.length : 1 },
    { nome: 'Revisões em dia', valor: estudados ? 1 - due.length / estudados : 1 },
    { nome: 'Entregas no prazo', valor: entregas.length ? 1 - atrasadas / entregas.length : 1 },
  ];
  const sync = Math.round((partes.reduce((s, p) => s + p.valor, 0) / partes.length) * 100);

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="text-center">
        <div className="text-glow text-4xl font-bold text-accent">{sync}%</div>
        <div className="text-[10px] uppercase tracking-widest text-muted">{sync >= 80 ? 'estável' : sync >= 50 ? 'moderado' : 'déficit'}</div>
      </div>
      <ul className="flex-1 space-y-1 text-xs">
        {partes.map((p) => (
          <li key={p.nome} className="flex justify-between">
            <span className="text-muted">{p.nome}</span>
            <span>{Math.round(p.valor * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Revisões vencidas (o que está pra esquecer). */
export function AbaRevisoes() {
  const { due } = useToday();
  const subjects = useStudy((s) => s.subjects);
  const go = useNav((s) => s.go);
  return (
    <div className="space-y-4">
      <PrevisaoRevisoes />
      {due.length === 0 ? (
        <Empty>Tudo em dia. O que você estuda volta aqui na hora certa.</Empty>
      ) : (
    <ul className="grid gap-1 sm:grid-cols-2">
      {due.map((t) => (
        <li key={t.id}>
          <button type="button" onClick={() => go('professor', t.id)} className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-panel-2">
            <span className="truncate">{topicPath(subjects, t)}</span>
            <BookOpen size={12} className="shrink-0 text-muted" />
          </button>
        </li>
      ))}
    </ul>
      )}
    </div>
  );
}

/**
 * Quantas revisões vencem em cada dia (as próximas 2 semanas). Mostra o que vem pela frente:
 * dia cheio de revisão = estudar coisa nova no dia anterior pesa mais. Atrasadas em âmbar.
 */
function PrevisaoRevisoes() {
  const topics = useStudy((s) => s.topics);
  const hoje = toLocalDate();
  const estudados = topics.filter((t) => t.lastStudiedAt);
  if (estudados.length === 0) return null;
  const atrasadas = estudados.filter((t) => t.review.due < hoje).length;
  const colunas: Coluna[] = [
    { rotulo: 'atr', titulo: 'atrasadas', valor: atrasadas, atencao: true },
    ...Array.from({ length: 14 }, (_, i) => {
      const d = addDays(hoje, i);
      const dia = WEEKDAYS[weekdayIndex(d)];
      return { divisor: i === 0, rotulo: i === 0 ? 'hoje' : dia.slice(0, 3), titulo: `${i === 0 ? 'hoje' : dia} ${formatShort(d)}`, valor: estudados.filter((t) => t.review.due === d).length, hoje: i === 0 };
    }),
  ];
  const semana = colunas.slice(1, 8).reduce((t, c) => t + c.valor, 0);
  return (
    <div>
      <p className="mb-2 text-xs text-muted">
        <b className="text-fg">{semana}</b> revisão(ões) nos próximos 7 dias
        {atrasadas > 0 && (
          <>
            {' '}
            · <b className="text-warn">{atrasadas} atrasada(s)</b>
          </>
        )}
      </p>
      <GraficoColunas colunas={colunas} unidade="tópico(s)" nomeValor="revisões" />
    </div>
  );
}
