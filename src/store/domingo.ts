import { create } from 'zustand';
import { persist } from '../lib/persistir';
import { toLocalDate, weekStartOf } from '../domain/dates';
import { domingoParaTexto, type PlanoDomingo } from '../domain/domingo';

// O que ele respondeu nos domingos (uma por semana, as últimas 12). Sincronizado.

interface DomingoState {
  semanas: Record<string, PlanoDomingo>;
  salvar: (p: PlanoDomingo) => void;
}

export const useDomingo = create<DomingoState>()(
  persist(
    (set) => ({
      semanas: {},
      salvar: (p) =>
        set((s) => {
          const semanas = { ...s.semanas, [p.weekStart]: p };
          const chaves = Object.keys(semanas).sort().slice(0, -12);
          for (const k of chaves) delete semanas[k];
          return { semanas };
        }),
    }),
    { name: 'neural-os.domingo', version: 1 },
  ),
);

/** O plano desta semana (o que ele respondeu no domingo passado), se fez. */
export const domingoDaSemana = (): PlanoDomingo | undefined => useDomingo.getState().semanas[weekStartOf(toLocalDate())];

export const domingoParaIA = (): string => {
  const p = domingoDaSemana();
  return p ? domingoParaTexto(p) : '';
};
