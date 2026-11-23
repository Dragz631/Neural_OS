import { create } from 'zustand';
import { persist } from '../lib/persistir';
import type { Cena } from '../domain/cena';
import type { Id } from '../domain/types';

// "Travei aqui" (Hugo, 20/11/2026): ele aponta o que não entendeu e o professor explica SÓ
// aquilo numa carta com mini lousa, presa por um fio ao chat. Cada carta diz de onde veio
// e também vai pra Lousa dele, num grupo só do professor. Salvo e sincronizado.

export type OrigemTravei = 'quadro' | 'texto' | 'chat';

export interface CartaTravei {
  id: Id;
  topicId: Id;
  topico: string;
  materia?: string;
  origem: OrigemTravei;
  /** O pedaço exato que ele apontou. */
  trecho: string;
  em: string;
  /** Resposta do professor (vazia enquanto ele pensa). */
  texto?: string;
  cena?: Cena;
  erro?: string;
  /** Escondida atrás do chat (só a ponta aparece, como baralho). */
  escondida?: boolean;
  /** Fechou: sai da pilha do chat, mas continua na Lousa. */
  fechada?: boolean;
  /** Já foi desenhada na Lousa (grupo do professor). */
  naLousa?: boolean;
}

export const NOME_ORIGEM: Record<OrigemTravei, string> = { quadro: 'quadro da aula', texto: 'texto da aula', chat: 'resposta do chat' };

interface CartasState {
  cartas: CartaTravei[];
  criar: (c: Omit<CartaTravei, 'id' | 'em'>) => Id;
  atualizar: (id: Id, p: Partial<CartaTravei>) => void;
}

export const useCartas = create<CartasState>()(
  persist(
    (set) => ({
      cartas: [],
      criar: (c) => {
        const id = `carta_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({ cartas: [{ ...c, id, em: new Date().toISOString() }, ...s.cartas].slice(0, 120) }));
        return id;
      },
      atualizar: (id, p) => set((s) => ({ cartas: s.cartas.map((c) => (c.id === id ? { ...c, ...p } : c)) })),
    }),
    { name: 'neural-os.cartas', version: 1 },
  ),
);

/** Pro professor: onde o aluno travou por último (é sobre ele, não é matéria). */
export function traveiParaIA(): string {
  const ultimas = useCartas
    .getState()
    .cartas.filter((c) => c.texto)
    .slice(0, 5);
  if (!ultimas.length) return '';
  return `ONDE ELE TRAVOU ("Travei aqui", mais recentes primeiro; é sobre o aluno, NÃO é matéria):\n${ultimas.map((c) => `- ${c.materia ? `${c.materia} › ` : ''}${c.topico}: "${c.trecho.slice(0, 140)}"`).join('\n')}\nSe o assunto da aula encostar nisso, retome de outro jeito.`;
}
