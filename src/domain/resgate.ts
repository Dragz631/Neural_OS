import type { Entrega } from './entregas';
import type { Prontidao } from './prontidao';
import type { Id } from './types';

// Modo Resgate (Hugo, 27/11/2026: "amanhã é a prova de estatística e eu não sei nada").
// Véspera de prova com pouca coisa estudada: o professor faz a triagem do que MAIS dá nota,
// corta o resto sem culpa e ensina em blocos curtos que cabem no tempo que o aluno tem.

export interface BlocoResgate {
  titulo: string;
  /** Tópico do app que este bloco estuda (casado ou criado ao montar o plano). */
  topicId?: Id;
  minutos: number;
  /** Por que cai na prova: cita o slide ou a questão da lista. */
  porque: string;
  /** O objetivo verificável: "calcular P(A|B) numa tabela 6×6". */
  saberFazer: string;
  /** A pegadinha de prova deste assunto. */
  pegadinha: string;
}

export interface PlanoResgate {
  /** Uma frase: a estratégia ("probabilidade é metade da lista: começa por ela"). */
  estrategia: string;
  blocos: BlocoResgate[];
  /** O que fica de fora hoje, de propósito. */
  deixaPraLa: string[];
  /** Fórmulas e regras que entram na folha final. */
  formulas: string[];
}

export interface Resgate {
  entregaId: Id;
  subjectId: Id;
  /** Minutos que ele disse ter. */
  minutos: number;
  plano: PlanoResgate;
  /** Índices dos blocos feitos. */
  feitos: number[];
  criadoEm: string;
  /** Hora de parar (ISO): dormir é o que grava. */
  pararEm: string;
  /** A folha de revisão de 1 página, quando gerada. */
  folha?: string;
}

export const TEMPOS = [60, 120, 180, 240] as const;

/** Prova ou teste hoje/amanhã, ainda aberta e com pouco pronto: hora do resgate. */
export function precisaResgate(e: Entrega, p: Prontidao): boolean {
  return (e.tipo === 'prova' || e.tipo === 'teste') && e.status !== 'entregue' && !!e.subjectId && p.diasFaltam !== undefined && p.diasFaltam >= 0 && p.diasFaltam <= 1 && p.pct < 60;
}

/** O próximo bloco ainda não feito (ou undefined se acabou). */
export const proximoBloco = (r: Resgate): number | undefined => {
  const i = r.plano.blocos.findIndex((_, k) => !r.feitos.includes(k));
  return i >= 0 ? i : undefined;
};

/** O que a aula do bloco leva pro professor (entra no "comoChegou" da aula). */
export function blocoVespera(r: Resgate, i: number): string {
  const b = r.plano.blocos[i];
  const outros = r.plano.blocos.map((x, k) => `${k + 1}. ${x.titulo}`).join('; ');
  return `MODO RESGATE: a prova é AMANHÃ e o aluno está começando do zero. Esta aula é o bloco ${i + 1} de ${r.plano.blocos.length} (~${b.minutos} min) do plano: ${outros}.
Objetivo deste bloco (ele tem que sair SABENDO FAZER): ${b.saberFazer}.
Por que cai: ${b.porque}. Pegadinha de prova: ${b.pegadinha}.
Como ensinar agora: só o essencial que dá nota, nada de história nem detalhe que não cai. Analogia do dia a dia primeiro, depois a RECEITA em passos curtos (1. quando usar → 2. passo a passo → 3. como conferir a resposta), depois UM exemplo resolvido no mesmo estilo dos exercícios da lista/slides, com cada conta explicada em palavras. Diga a pegadinha. Os 3 minidesafios são exercícios curtos no formato da prova (do mais fácil ao parecido com a lista), sobre ESTE objetivo.`;
}

/** Pro chat e a correção: estamos em véspera, ajuste o ritmo. */
export function vesperaParaIA(r: Resgate, materia: string): string {
  const i = proximoBloco(r);
  const agora = i !== undefined ? r.plano.blocos[i] : undefined;
  return `VÉSPERA DE PROVA (${materia}, amanhã): modo resgate. ${agora ? `Agora ele está no bloco "${agora.titulo}" (objetivo: ${agora.saberFazer}).` : 'Ele já passou por todos os blocos do plano.'} Respostas curtas e diretas no que cai na prova; ainda faça pensar (não entregue a resposta dos exercícios), mas com dicas mais rápidas: o tempo é curto.`;
}
