import { create } from 'zustand';

// Tela dividida da aba Professor (Hugo, 24/11/2026): o chat vira uma coluna de verdade,
// que empurra a aula em vez de ficar por cima. A escolha é DESTE aparelho (no PC a coluna
// larga, no tablet estreita), então fica no localStorage e não vai pro arquivo sincronizado.

const CHAVE = 'neural-os-aparelho.divisao';

export interface Divisao {
  /** Chat do professor aberto (coluna no PC/tablet, folha no celular). */
  chatAberto: boolean;
  /** Largura da coluna do chat, em px. */
  chatLargura: number;
  /** Largura da coluna de anotações/treino ao lado do quadro, em px. */
  notasLargura: number;
  /** "Lado a lado": quanto do espaço fica com o quadro do professor (0.25 a 0.75). */
  ladoProporcao: number;
  /** Chat SOLTO (janela que se arrasta) em vez de coluna (Hugo, 24/11/2026: "traz o flutuante como opção"). */
  flutuante: boolean;
  /** Canto de cima-esquerda da janela solta (-1 = canto de baixo à direita). */
  flutX: number;
  flutY: number;
  flutAltura: number;
}

export const LIMITES = {
  chat: [300, 620] as const,
  notas: [300, 560] as const,
  lado: [0.25, 0.75] as const,
  altura: [280, 1400] as const,
};

const PADRAO: Divisao = { chatAberto: false, chatLargura: 380, notasLargura: 380, ladoProporcao: 0.5, flutuante: false, flutX: -1, flutY: -1, flutAltura: 560 };

const prender = (v: unknown, [min, max]: readonly [number, number], padrao: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao);

function ler(): Divisao {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Divisao>;
    return {
      chatAberto: typeof bruto.chatAberto === 'boolean' ? bruto.chatAberto : PADRAO.chatAberto,
      chatLargura: prender(bruto.chatLargura, LIMITES.chat, PADRAO.chatLargura),
      notasLargura: prender(bruto.notasLargura, LIMITES.notas, PADRAO.notasLargura),
      ladoProporcao: prender(bruto.ladoProporcao, LIMITES.lado, PADRAO.ladoProporcao),
      flutuante: typeof bruto.flutuante === 'boolean' ? bruto.flutuante : PADRAO.flutuante,
      flutX: typeof bruto.flutX === 'number' && Number.isFinite(bruto.flutX) ? bruto.flutX : -1,
      flutY: typeof bruto.flutY === 'number' && Number.isFinite(bruto.flutY) ? bruto.flutY : -1,
      flutAltura: prender(bruto.flutAltura, LIMITES.altura, PADRAO.flutAltura),
    };
  } catch {
    return { ...PADRAO };
  }
}

interface DivisaoState extends Divisao {
  mudar: (d: Partial<Divisao>) => void;
}

export const useDivisao = create<DivisaoState>()((set, get) => ({
  ...ler(),
  mudar: (d) => {
    set({
      ...d,
      ...(d.chatLargura !== undefined && { chatLargura: prender(d.chatLargura, LIMITES.chat, PADRAO.chatLargura) }),
      ...(d.notasLargura !== undefined && { notasLargura: prender(d.notasLargura, LIMITES.notas, PADRAO.notasLargura) }),
      ...(d.ladoProporcao !== undefined && { ladoProporcao: prender(d.ladoProporcao, LIMITES.lado, PADRAO.ladoProporcao) }),
    });
    try {
      const { chatAberto, chatLargura, notasLargura, ladoProporcao, flutuante, flutX, flutY, flutAltura } = get();
      localStorage.setItem(CHAVE, JSON.stringify({ chatAberto, chatLargura, notasLargura, ladoProporcao, flutuante, flutX, flutY, flutAltura }));
    } catch {
      // sem armazenamento: vale só nesta visita
    }
  },
}));
