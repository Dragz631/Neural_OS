import { addDays } from './dates';
import type { Id, LocalDate, StudySession, Subject, Topic } from './types';

// Feedback de domingo, estilo "missão cumprida" (Hugo, 16/11/2026): como ele se saiu na
// semana. Conquistas, tabuada, Feed, o melhor exercício com o tempo. Só números de verdade:
// o que não tem registro não aparece (nada de inventar pra ficar bonito).

export interface DiarioSemana {
  tabuadaAcertos: number;
  tabuadaErros: number;
  tabuadaMelhorMs?: number;
  feedRodadas: number;
  feedCartoes: number;
  feedAcertos: number;
  melhorCombo: number;
  trofeus: { id: string; nome: string; data: LocalDate }[];
}

export const semanaVazia = (): DiarioSemana => ({ tabuadaAcertos: 0, tabuadaErros: 0, feedRodadas: 0, feedCartoes: 0, feedAcertos: 0, melhorCombo: 0, trofeus: [] });

export interface ResumoSemana {
  weekStart: LocalDate;
  minutos: number;
  /** Mesma conta na semana anterior (pra comparar). */
  minutosAntes: number;
  dias: number;
  xp: number;
  /** Tópicos que ele PROVOU nesta semana (prova da IA, nota 70+). */
  provados: { titulo: string; materia?: string; nota: number }[];
  /** A sessão com a maior nota conferida, e quanto tempo levou. */
  melhor?: { titulo: string; tipo: string; nota: number; minutos: number };
  porMateria: { nome: string; minutos: number }[];
  diario: DiarioSemana;
  /** 1 a 5 estrelas, pela regra abaixo. */
  estrelas: number;
  /** A frase do fim: o que mais pesou na semana. */
  frase: string;
}

const NOME_TIPO: Record<string, string> = { aula: 'aula', leitura: 'leitura', desafio: 'desafio', revisao: 'revisão', explicacao: 'explicação' };

const conferida = (s: StudySession) => s.score !== undefined && s.avaliadoPor === 'ia';

export function resumoDaSemana(o: { weekStart: LocalDate; sessions: StudySession[]; topics: Topic[]; subjects: Subject[]; diario?: DiarioSemana }): ResumoSemana {
  const fim = addDays(o.weekStart, 6);
  const daSemana = o.sessions.filter((s) => s.date >= o.weekStart && s.date <= fim);
  const antes = addDays(o.weekStart, -7);
  const minutosAntes = o.sessions.filter((s) => s.date >= antes && s.date < o.weekStart).reduce((n, s) => n + s.minutes, 0);
  const topico = new Map<Id, Topic>(o.topics.map((t) => [t.id, t]));
  const materia = new Map<Id, string>(o.subjects.map((s) => [s.id, s.name]));

  // Provado nesta semana = a primeira prova 70+ do tópico caiu aqui (não conta de novo o que já tinha provado).
  const jaProvado = new Set(o.sessions.filter((s) => s.date < o.weekStart && conferida(s) && (s.kind === 'explicacao' || s.kind === 'revisao') && s.score! >= 70).map((s) => s.topicId));
  const provados: ResumoSemana['provados'] = [];
  for (const s of daSemana) {
    if (!conferida(s) || !(s.kind === 'explicacao' || s.kind === 'revisao') || s.score! < 70 || jaProvado.has(s.topicId)) continue;
    jaProvado.add(s.topicId);
    const t = topico.get(s.topicId);
    provados.push({ titulo: t?.title ?? 'tópico apagado', materia: t ? materia.get(t.subjectId) : undefined, nota: s.score! });
  }

  const melhorS = daSemana.filter(conferida).sort((a, b) => b.score! - a.score! || a.minutes - b.minutes)[0];
  const melhor = melhorS ? { titulo: topico.get(melhorS.topicId)?.title ?? 'tópico apagado', tipo: NOME_TIPO[melhorS.kind] ?? melhorS.kind, nota: melhorS.score!, minutos: melhorS.minutes } : undefined;

  const mins = new Map<string, number>();
  for (const s of daSemana) {
    const t = topico.get(s.topicId);
    const nome = (t && materia.get(t.subjectId)) ?? 'Outros';
    mins.set(nome, (mins.get(nome) ?? 0) + s.minutes);
  }
  const porMateria = [...mins].map(([nome, minutos]) => ({ nome, minutos })).sort((a, b) => b.minutos - a.minutos);

  const minutos = daSemana.reduce((n, s) => n + s.minutes, 0);
  const dias = new Set(daSemana.map((s) => s.date)).size;
  const xp = daSemana.reduce((n, s) => n + (s.xp ?? 0), 0);
  const diario = o.diario ?? semanaVazia();

  // Estrelas: constância e aprendizado provado valem mais que horas.
  const estrelas = Math.max(1, Math.min(5, (dias >= 2 ? 1 : 0) + (dias >= 4 ? 1 : 0) + (provados.length >= 1 ? 1 : 0) + (provados.length >= 3 ? 1 : 0) + (minutos >= 180 ? 1 : 0)));

  const frase =
    minutos === 0
      ? 'Semana parada. Tudo bem, acontece: o que importa é voltar. Começa pequeno amanhã.'
      : provados.length >= 3
        ? `Você provou ${provados.length} assuntos. Isso é aprendizado de verdade, não só tempo sentado.`
        : provados.length > 0
          ? `Você provou ${provados.length === 1 ? 'um assunto' : `${provados.length} assuntos`}. Próxima semana: mais um.`
          : dias >= 3
            ? 'Constância boa. Agora falta provar: termine um assunto com a prova do professor.'
            : minutosAntes > minutos
              ? 'Semana mais fraca que a anterior. Sem drama: planeja o domingo e volta no ritmo.'
              : 'Você estudou. Próximo passo: estudar em mais dias, mesmo que seja pouco.';

  return { weekStart: o.weekStart, minutos, minutosAntes, dias, xp, provados, melhor, porMateria, diario, estrelas, frase };
}

/** Qual semana mostrar: no domingo, a que está acabando; nos outros dias, a anterior. */
export function semanaDoFeedback(weekStartHoje: LocalDate, ehDomingo: boolean): LocalDate {
  return ehDomingo ? weekStartHoje : addDays(weekStartHoje, -7);
}
