import { create } from 'zustand';
import { persist } from '../lib/persistir';
import { toLocalDate, weekStartOf } from '../domain/dates';
import { semanaVazia, type DiarioSemana } from '../domain/feedbackSemana';

// Contadores da semana que não ficam guardados com data em outro lugar (tabuada, Feed,
// troféus). As sessões de estudo já têm data e são lidas direto. Últimas 12 semanas.

interface DiarioSemanaState {
  semanas: Record<string, DiarioSemana>;
  /** Semana cujo feedback ele já viu (pra não abrir sozinho de novo). */
  visto?: string;
  tabuada: (certo: boolean, ms: number) => void;
  rodada: (cartoes: number, acertos: number, combo: number) => void;
  trofeus: (lista: { id: string; nome: string }[]) => void;
  marcarVisto: (weekStart: string) => void;
}

const mexer = (s: DiarioSemanaState, f: (d: DiarioSemana) => DiarioSemana) => {
  const ws = weekStartOf(toLocalDate());
  const semanas = { ...s.semanas, [ws]: f(s.semanas[ws] ?? semanaVazia()) };
  for (const k of Object.keys(semanas).sort().slice(0, -12)) delete semanas[k];
  return { semanas };
};

export const useDiarioSemana = create<DiarioSemanaState>()(
  persist(
    (set) => ({
      semanas: {},
      tabuada: (certo, ms) =>
        set((s) =>
          mexer(s, (d) => ({
            ...d,
            tabuadaAcertos: d.tabuadaAcertos + (certo ? 1 : 0),
            tabuadaErros: d.tabuadaErros + (certo ? 0 : 1),
            tabuadaMelhorMs: certo && (!d.tabuadaMelhorMs || ms < d.tabuadaMelhorMs) ? ms : d.tabuadaMelhorMs,
          })),
        ),
      rodada: (cartoes, acertos, combo) =>
        set((s) => mexer(s, (d) => ({ ...d, feedRodadas: d.feedRodadas + 1, feedCartoes: d.feedCartoes + cartoes, feedAcertos: d.feedAcertos + acertos, melhorCombo: Math.max(d.melhorCombo, combo) }))),
      trofeus: (lista) =>
        set((s) => mexer(s, (d) => ({ ...d, trofeus: [...d.trofeus, ...lista.filter((t) => !d.trofeus.some((x) => x.id === t.id)).map((t) => ({ ...t, data: toLocalDate() }))] }))),
      marcarVisto: (visto) => set({ visto }),
    }),
    { name: 'neural-os.diarioSemana', version: 1 },
  ),
);
