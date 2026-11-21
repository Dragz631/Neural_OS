import { addDays, diffDays } from './dates';
import type { Entrega, TipoEntrega } from './entregas';
import { normalizar } from './importacao';
import type { LocalDate, StudySession, Subject, Topic } from './types';

// Painel de provas, testes e trabalhos (pedido do Hugo, 20/11/2026): quanto falta e
// quanto ele JÁ estudou pra cada um. Serve pra ele ter controle e pra mostrar pros pais
// que estudar dá trabalho. A barra nunca inventa: diz de onde vem o número.

/** Horas de referência por tipo, quando a matéria ainda não tem tópicos pra medir. */
export const META_MINUTOS: Record<TipoEntrega, number> = { prova: 360, teste: 180, trabalho: 240, exercicio: 120, outro: 120 };

/** Quantos dias antes do prazo o estudo já conta pra ele (o que foi antes disso é outra matéria da vida). */
const JANELA_DIAS = 30;

export interface Prontidao {
  /** Dias até o prazo (0 = hoje, negativo = passou). undefined = sem data. */
  diasFaltam?: number;
  /** Minutos estudados no app pra matéria, dentro da janela, mais os de fora. */
  minutos: number;
  minutosFora: number;
  /** Tópicos da matéria provados (prova da IA, nota 70+) e o total. */
  provados: number;
  totalTopicos: number;
  /** 0 a 100. */
  pct: number;
  /** De onde veio o pct, pra tela explicar. */
  base: 'topicos' | 'horas';
}

export function prontidao(e: Entrega, f: { topics: Topic[]; sessions: StudySession[]; provados: Set<string>; hoje: LocalDate }): Prontidao {
  const diasFaltam = e.prazo ? diffDays(e.prazo, f.hoje) : undefined;
  const minutosFora = e.minutosFora ?? 0;
  const topicos = e.subjectId ? f.topics.filter((t) => t.subjectId === e.subjectId) : [];
  const ids = new Set(topicos.map((t) => t.id));
  const desde = e.prazo ? addDays(e.prazo, -JANELA_DIAS) : addDays(f.hoje, -JANELA_DIAS);
  const noApp = f.sessions.filter((s) => ids.has(s.topicId) && s.date >= desde).reduce((n, s) => n + s.minutes, 0);
  const minutos = noApp + minutosFora;
  const provados = topicos.filter((t) => f.provados.has(t.id)).length;

  // Trabalho e exercício se medem por tempo dedicado; prova e teste, pelo que você provou que sabe.
  const porTopicos = topicos.length > 0 && (e.tipo === 'prova' || e.tipo === 'teste');
  const pct = porTopicos
    ? Math.round((provados / topicos.length) * 100)
    : Math.min(100, Math.round((minutos / META_MINUTOS[e.tipo]) * 100));
  return { diasFaltam, minutos, minutosFora, provados, totalTopicos: topicos.length, pct, base: porTopicos ? 'topicos' : 'horas' };
}

/** "hoje", "amanhã", "faltam 5 dias", "passou há 2 dias". `curto`: "5d" (pra widget pequeno). */
export function quantoFalta(dias?: number, curto = false): string {
  if (dias === undefined) return 'sem data';
  if (curto) return dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : dias > 1 ? `${dias}d` : 'passou';
  if (dias === 0) return 'é hoje';
  if (dias === 1) return 'amanhã';
  if (dias > 1) return `faltam ${dias} dias`;
  return dias === -1 ? 'passou ontem' : `passou há ${-dias} dias`;
}

/** 95 → "1h35"; 40 → "40 min". */
export function horas(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** Acha a matéria pelo nome que aparece no título ou nas tags ("Prova de Cálculo I" → Cálculo I). */
export function materiaPeloTexto(texto: string, subjects: Pick<Subject, 'id' | 'name'>[]): string | undefined {
  const t = normalizar(texto);
  // A mais comprida primeiro: "Cálculo II" ganha de "Cálculo".
  return [...subjects].sort((a, b) => b.name.length - a.name.length).find((s) => {
    const n = normalizar(s.name);
    return n.length >= 3 && t.includes(n);
  })?.id;
}

/** Prova da Notion com "teste" no nome é teste. */
export const tipoPeloTitulo = (titulo: string, tipo: TipoEntrega): TipoEntrega => (tipo === 'prova' && /\bteste\b/i.test(titulo) ? 'teste' : tipo);
