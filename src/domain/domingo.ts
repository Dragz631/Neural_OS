import { diffDays } from './dates';
import type { Entrega } from './entregas';
import type { Id, LocalDate, PlanItem, Topic } from './types';

// Domingo guiado (Hugo, 16/11/2026): no domingo ele responde poucas perguntas e a semana
// sai montada com TODAS as matérias que importam, não só o Target. As perguntas foram
// escolhidas pra alimentar o professor (sem IA aqui: regra fixa e explicável).

/** Quanto tempo ele tem no dia. */
export type TempoDia = 0 | 20 | 45 | 90;
export const TEMPOS: { valor: TempoDia; nome: string }[] = [
  { valor: 0, nome: 'Nada' },
  { valor: 20, nome: 'Pouco' },
  { valor: 45, nome: 'Normal' },
  { valor: 90, nome: 'Muito' },
];

export const ATRAPALHOU = ['Cansaço', 'Celular e redes', 'Não sabia por onde começar', 'Faltou tempo', 'Matéria difícil demais', 'Interrupção em casa', 'Nada, foi bem'] as const;
export const JEITO = ['Mais desenho', 'Mais exercício', 'Mais devagar', 'Mais desafio'] as const;

export interface RespostasDomingo {
  /** O assunto que ainda está nebuloso (o professor retoma). */
  nebuloso: string;
  atrapalhou: string[];
  /** O que ele quer conseguir até o próximo domingo. */
  meta: string;
  jeito: string[];
}

export interface PlanoDomingo {
  /** Segunda-feira da semana planejada. */
  weekStart: LocalDate;
  respostas: RespostasDomingo;
  materias: { subjectId: Id; nome: string; peso: number }[];
  tempos: TempoDia[];
  em: string;
}

/** O que o professor lê sobre a semana (é sobre o aluno, não é matéria). */
export function domingoParaTexto(p: PlanoDomingo): string {
  const r = p.respostas;
  const linhas = [
    r.nebuloso.trim() && `- Ainda nebuloso pra ele: "${r.nebuloso.trim().slice(0, 200)}". Quando o assunto da aula encostar nisso, retome com outro jeito.`,
    r.atrapalhou.length && !r.atrapalhou.includes('Nada, foi bem') && `- O que atrapalhou a semana passada: ${r.atrapalhou.join(', ')}.${r.atrapalhou.includes('Cansaço') ? ' Prefira aulas curtas e concretas.' : ''}${r.atrapalhou.includes('Não sabia por onde começar') ? ' Termine sempre dizendo o próximo passo exato.' : ''}${r.atrapalhou.includes('Matéria difícil demais') ? ' Comece mais de baixo e confira a base antes.' : ''}`,
    r.meta.trim() && `- Meta dele até domingo: "${r.meta.trim().slice(0, 200)}". Ligue a aula a essa meta quando fizer sentido.`,
    r.jeito.length && `- Essa semana ele pediu: ${r.jeito.join(', ').toLowerCase()}.`,
    p.materias.length && `- Matérias da semana: ${p.materias.map((m) => m.nome).join(', ')}.`,
  ].filter(Boolean);
  return linhas.length ? `PLANO DA SEMANA (ele respondeu no domingo; é sobre o aluno, NÃO é matéria):\n${linhas.join('\n')}` : '';
}

/** Peso 1 a 3: prova ou teste chegando pesa mais. Diz o porquê pra tela. */
export function pesoDaMateria(subjectId: Id, entregas: Entrega[], hoje: LocalDate, ehTarget: boolean): { peso: number; porque: string } {
  const prox = entregas
    .filter((e) => e.subjectId === subjectId && e.status !== 'entregue' && e.prazo && diffDays(e.prazo, hoje) >= 0)
    .map((e) => ({ e, dias: diffDays(e.prazo!, hoje) }))
    .sort((a, b) => a.dias - b.dias)[0];
  if (prox && prox.dias <= 7) return { peso: 3, porque: `${prox.e.tipo} em ${prox.dias === 0 ? 'hoje' : `${prox.dias} dia(s)`}` };
  if (prox && prox.dias <= 21) return { peso: 2, porque: `${prox.e.tipo} em ${prox.dias} dias` };
  if (ehTarget) return { peso: 2, porque: 'é o seu foco (Target)' };
  return { peso: 1, porque: prox ? `${prox.e.tipo} em ${prox.dias} dias` : 'sem prova marcada' };
}

export interface MateriaDaSemana {
  subjectId: Id;
  nome: string;
  peso: number;
  /** Os próximos tópicos dele, na ordem da trilha (os já provados ficam de fora). */
  fila: { topicId: Id; titulo: string }[];
}

const AULA_MAX = 40;
const PRATICA = 15;
const REVISAO = 10;

/**
 * Monta a semana: cada dia com tempo ganha 1 aula (2 se tiver muito tempo, de matérias
 * diferentes), na ordem da trilha de cada matéria. Quem tem prova perto aparece mais
 * (rodízio por peso). Sobrou tempo: prática do que acabou de ver. Domingo: só revisão.
 */
export function montarSemana(o: {
  datas: LocalDate[];
  hoje: LocalDate;
  materias: MateriaDaSemana[];
  tempos: TempoDia[];
  /** Tópicos com revisão marcada (a revisão cai no dia em que vence). */
  topics: Topic[];
  makeId: () => string;
}): PlanItem[][] {
  const ativas = o.materias.filter((m) => m.fila.length > 0);
  const atual = new Map(ativas.map((m) => [m.subjectId, 0]));
  const pos = new Map(ativas.map((m) => [m.subjectId, 0]));
  const somaPeso = ativas.reduce((n, m) => n + m.peso, 0);

  // Rodízio por peso (o "smooth weighted round robin"): justo e sem repetir à toa.
  const escolher = (fora: Set<Id>): MateriaDaSemana | undefined => {
    let melhor: MateriaDaSemana | undefined;
    for (const m of ativas) {
      if (fora.has(m.subjectId) || pos.get(m.subjectId)! >= m.fila.length) continue;
      atual.set(m.subjectId, atual.get(m.subjectId)! + m.peso);
      if (!melhor || atual.get(m.subjectId)! > atual.get(melhor.subjectId)!) melhor = m;
    }
    if (melhor) atual.set(melhor.subjectId, atual.get(melhor.subjectId)! - somaPeso);
    return melhor;
  };

  // Revisão já vencida cai no primeiro dia que ainda dá pra estudar.
  const primeiro = o.datas.find((d) => d >= o.hoje);
  return o.datas.map((data, i) => {
    if (data < o.hoje) return [];
    // As revisões o app já mostra sozinho no dia (Hoje e a semana): aqui só descontam o tempo.
    const revisoes = Math.min(2, o.topics.filter((t) => t.lastStudiedAt && (t.review.due === data || (data === primeiro && t.review.due < data))).length);
    const itens: PlanItem[] = [];
    if (i === 6) return itens; // domingo: só as revisões (que o app já mostra) e planejar
    let sobra = (o.tempos[i] ?? 0) - revisoes * REVISAO;
    const hoje = new Set<Id>();
    let ultima: PlanItem | undefined;
    while (sobra >= 20 && hoje.size < 2) {
      const m = escolher(hoje);
      if (!m) break;
      const t = m.fila[pos.get(m.subjectId)!];
      pos.set(m.subjectId, pos.get(m.subjectId)! + 1);
      hoje.add(m.subjectId);
      // Cabe aula cheia e mais coisa? 40. Cabe aula + prática? deixa os 15 da prática. Senão, o que tiver.
      const minutos = sobra >= AULA_MAX + 20 ? AULA_MAX : sobra >= 20 + PRATICA ? Math.min(AULA_MAX, sobra - PRATICA) : Math.min(sobra, AULA_MAX);
      ultima = { id: o.makeId(), topicId: t.topicId, title: `${m.nome} · ${t.titulo}`, kind: 'aula', minutes: minutos, done: false };
      itens.push(ultima);
      sobra -= minutos;
      if (sobra < 20 + PRATICA) break;
    }
    if (ultima && sobra >= PRATICA) itens.push({ ...ultima, id: o.makeId(), title: `Praticar: ${ultima.title}`, kind: 'desafio', minutes: PRATICA });
    return itens;
  });
}
