import { create } from 'zustand';

// O que a pessoa selecionou no quadro agora (texto legível, via describeScene).
// O chat do professor usa isso pra saber DE QUAL PARTE ela está falando.
// Não é salvo: seleção é coisa do momento.

interface SelecaoState {
  boardId?: string;
  texto: string;
  /** Os elementos selecionados (pra trocar o desenho ruim pelo novo, no mesmo lugar). */
  ids: string[];
  definir: (boardId: string, texto: string, ids?: string[]) => void;
  limpar: () => void;
  /** "Mostrar no quadro" (vindo do chat): o quadro vai até esses elementos e seleciona. */
  irPara?: { boardId: string; ids: string[]; sumiu?: () => void };
  mostrar: (boardId: string, ids: string[], sumiu?: () => void) => void;
  feito: () => void;
}

export const useSelecaoQuadro = create<SelecaoState>()((set) => ({
  texto: '',
  ids: [],
  definir: (boardId, texto, ids = []) => set({ boardId, texto, ids }),
  limpar: () => set({ boardId: undefined, texto: '', ids: [] }),
  mostrar: (boardId, ids, sumiu) => set({ irPara: { boardId, ids, sumiu } }),
  feito: () => set({ irPara: undefined }),
}));
