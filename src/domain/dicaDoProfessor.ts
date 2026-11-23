import type { Id, LocalDate, StudySession, Subject, Topic } from './types';

// Dica do professor (Hugo, 16/11/2026): UMA por dia, em cima das lacunas que as provas
// mostraram. Não entrega resposta: dá um desafio pequeno pra ele fechar o buraco sozinho
// (independência). Sem lacuna guardada, uma dica de como aprender sem depender de ninguém.

export interface Dica {
  chave: string;
  tipo: 'lacuna' | 'autonomia';
  texto: string;
  /** O desafio do dia (o que ele faz sozinho). */
  desafio: string;
  topicId?: Id;
  topico?: string;
  materia?: string;
}

const DESAFIOS = [
  'Sem olhar nada: escreve em 2 frases como você explicaria isso pra um amigo.',
  'Inventa um exemplo seu, com números ou coisas do dia a dia, que mostre isso funcionando.',
  'Se você fosse o professor, que questão de prova faria sobre isso? Escreve a pergunta e tenta responder.',
  'Desenha isso num papel em 1 minuto. Onde a caneta travar, é ali que está o buraco.',
];

const AUTONOMIA: Omit<Dica, 'chave' | 'tipo'>[] = [
  { texto: 'Antes de pedir ajuda, escreve o que você já tentou e onde travou.', desafio: 'Na próxima vez que travar, faz isso antes de abrir o chat. Muitas vezes só escrever já destrava.' },
  { texto: 'Lembrar sem olhar ensina mais que reler.', desafio: 'Hoje, antes de abrir a aula, escreve tudo que lembra da última. Depois confere o que faltou.' },
  { texto: 'Errar de propósito antes ajuda a fixar.', desafio: 'Antes da próxima aula, chuta a resposta do tópico. Errar o chute e ver o certo depois fixa mais.' },
  { texto: 'Um assunto por vez rende mais que três pela metade.', desafio: 'Escolhe UMA coisa pra hoje e só troca quando provar que sabe.' },
  { texto: 'Explicar é o teste de verdade: se não sai em palavras simples, ainda não entendeu.', desafio: 'Pega o último assunto que você estudou e explica em voz alta, como pra uma criança de 10 anos.' },
  { texto: 'Pergunta "por quê?" até chegar no fundo.', desafio: 'Escolhe uma fórmula ou regra da semana e pergunta "por que é assim?" três vezes seguidas.' },
];

/** Número estável por dia (a dica não muda se ele recarregar a página). */
const numeroDoDia = (hoje: LocalDate) => [...hoje].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export function dicaDoDia(o: { hoje: LocalDate; sessions: StudySession[]; topics: Topic[]; subjects: Subject[]; resolvidas: string[] }): Dica {
  const n = numeroDoDia(o.hoje);
  const topico = new Map(o.topics.map((t) => [t.id, t]));
  const materia = new Map(o.subjects.map((s) => [s.id, s.name]));
  const feitas = new Set(o.resolvidas);

  // A prova mais recente de cada tópico manda: se a última já não teve lacuna, ele fechou o buraco.
  const ultimaProva = new Map<Id, StudySession>();
  for (const s of o.sessions) if (s.avaliadoPor === 'ia' && (s.kind === 'explicacao' || s.kind === 'revisao')) ultimaProva.set(s.topicId, s);
  const candidatas = [...ultimaProva.values()]
    .filter((s) => topico.has(s.topicId))
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((s) => (s.lacunas ?? []).map((l) => ({ s, l: l.trim() })))
    .filter(({ s, l }) => l && !feitas.has(`${s.topicId}|${l}`))
    .slice(0, 6); // as mais recentes: o que está fresco vale mais

  if (candidatas.length) {
    const { s, l } = candidatas[n % candidatas.length];
    const t = topico.get(s.topicId)!;
    return { chave: `${s.topicId}|${l}`, tipo: 'lacuna', texto: l, desafio: DESAFIOS[n % DESAFIOS.length], topicId: t.id, topico: t.title, materia: materia.get(t.subjectId) };
  }
  const a = AUTONOMIA[n % AUTONOMIA.length];
  return { chave: `autonomia|${n % AUTONOMIA.length}|${o.hoje}`, tipo: 'autonomia', ...a };
}
