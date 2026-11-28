import { create } from 'zustand';

// A explicação está visível agora? (só nesta visita, não grava.)
// Serve pra segurar os exercícios até a aula aparecer (Hugo, 27/11/2026: respondia sem ter a explicação).

interface AulaNaTela {
  /** tópico → chave da aula que está na tela (desenhada ou em texto). */
  visivel: Record<string, string>;
  /** tópicos em que a pessoa disse "já estudei, libera os exercícios". */
  liberado: Record<string, true>;
  mostrar: (topicId: string, chave: string) => void;
  liberar: (topicId: string) => void;
}

export const useAulaNaTela = create<AulaNaTela>()((set) => ({
  visivel: {},
  liberado: {},
  mostrar: (topicId, chave) => set((s) => (s.visivel[topicId] === chave ? s : { visivel: { ...s.visivel, [topicId]: chave } })),
  liberar: (topicId) => set((s) => ({ liberado: { ...s.liberado, [topicId]: true } })),
}));

export const chaveDaAula = (generatedAt: string) => `aula:${generatedAt}`;
