import { nextStep, type NextStep } from '../domain/nextStep';
import { proximoBloco } from '../domain/resgate';
import { resgateAtivo, useResgate } from '../store/resgate';
import { useStudy } from '../store/study';
import { useToday } from './useToday';

/** O próximo passo de agora (o mesmo cálculo pra barra e pro Lobby). */
export function useNextStep(): { step: NextStep; tired: boolean; resgate?: { entregaId: string; bloco: number } } {
  const { missions, due, targetTopic, checkin } = useToday();
  const hasTopics = useStudy((s) => s.topics.length > 0);
  useResgate((s) => s.porEntrega); // recalcula quando um bloco é marcado
  const tired = checkin?.energy === 1;
  // Véspera de prova: o próximo bloco do resgate vem antes do plano do dia (Hugo, 27/11/2026).
  const r = resgateAtivo();
  const i = r ? proximoBloco(r) : undefined;
  const b = r && i !== undefined ? r.plano.blocos[i] : undefined;
  if (r && b?.topicId && i !== undefined) {
    return {
      step: { title: `Resgate ${i + 1}/${r.plano.blocos.length}: ${b.titulo}`, why: `Prova amanhã. 🎯 ${b.saberFazer}`, minutes: b.minutos, kind: 'aula', topicId: b.topicId, action: 'professor' },
      tired,
      resgate: { entregaId: r.entregaId, bloco: i },
    };
  }
  return { step: nextStep({ missions, due, target: targetTopic, hasTopics, tired }), tired };
}
