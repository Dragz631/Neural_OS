import { create } from 'zustand';
import { persist } from '../lib/persistir';
import { toLocalDate } from '../domain/dates';
import type { Chegada, PlanoDaChegada } from '../domain/chegada';
import type { IdRitmo } from '../domain/foco';
import type { Id } from '../domain/types';

// O "Cheguei" de hoje e o "onde parou" (pra voltar de uma interrupção sem procurar nada).
// Salvo e sincronizado: chegou pelo celular, o PC sabe.

export interface Hoje {
  data: string;
  chegada: Chegada;
  plano: PlanoDaChegada;
  topicId?: Id;
  motivo?: 'revisao' | 'trilha' | 'target' | 'resgate';
  porque?: string;
  em: string;
}

export interface OndeParou {
  topicId?: Id;
  ritmo: IdRitmo;
  /** Blocos que ainda faltavam. */
  blocos: number;
  em: number;
}

interface ChegadaState {
  hoje?: Hoje;
  ondeParou?: OndeParou;
  salvarHoje: (h: Hoje) => void;
  marcarOndeParou: (o: OndeParou | undefined) => void;
  esquecerHoje: () => void;
}

export const useChegada = create<ChegadaState>()(
  persist(
    (set) => ({
      salvarHoje: (hoje) => set({ hoje }),
      marcarOndeParou: (ondeParou) => set({ ondeParou }),
      esquecerHoje: () => set({ hoje: undefined }),
    }),
    { name: 'neural-os.chegada', version: 1 },
  ),
);

/** O plano de hoje, se ele já disse "cheguei" hoje. */
export const chegadaDeHoje = (): Hoje | undefined => {
  const h = useChegada.getState().hoje;
  return h && h.data === toLocalDate() ? h : undefined;
};

/** Pro professor: como o aluno chegou hoje (vazio se não disse). */
export function chegadaParaIA(): string {
  return chegadaDeHoje()?.plano.paraAula ?? '';
}

/** Pra o Lobby saber se o card do Cheguei já ocupa o lugar do Próximo passo. */
export const useChegouHoje = () => useChegada((s) => s.hoje?.data === toLocalDate() || !!s.ondeParou);
