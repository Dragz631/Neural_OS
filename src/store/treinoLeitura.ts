import { create } from 'zustand';
import { persist } from '../lib/persistir';

// Treino de interpretação (Hugo, 24/11/2026: "um dos meus maiores problemas é ter uma questão e
// não saber interpretar"). Ele NÃO resolve: diz o que a questão pede, o que ela dá e a palavra
// que manda. O professor corrige só a leitura. Fica guardado pra subir o tamanho do enunciado
// e pra o professor saber como a leitura dele está indo. Sincronizado.

export type Campo = 'pede' | 'da' | 'comando';
export type Veredito = 'certo' | 'quase' | 'errado';

export interface CorrecaoLeitura {
  nota: number;
  campos: Record<Campo, { veredito: Veredito; dica: string }>;
  /** Palavras do enunciado que mandam no que fazer (pra grifar). */
  palavrasChave: string[];
  /** O que pegou: leitura (não viu o que pedia), conteúdo (leu certo, faltou matéria) ou nada. */
  tropeco: 'leitura' | 'conteudo' | 'nenhum';
  fala: string;
  /** A leitura do professor: só aparece depois da 2ª tentativa ou quando passa. */
  modelo: Record<Campo, string>;
  /** Pergunta que ele escreveu DENTRO de um campo ("o que é distrator?"): a resposta vai no balão. */
  duvida?: string;
}

/** Dúvida feita no meio do treino, com a resposta do professor (balão ASCII). */
export interface Duvida {
  p: string;
  r?: string;
}

export interface Rodada {
  em: string;
  topico: string;
  nivel: number;
  nota: number;
  tropeco: CorrecaoLeitura['tropeco'];
}

export interface QuestaoAtual {
  topicId: string;
  enunciado: string;
  origem: 'professor' | 'minha';
  nivel: number;
  respostas: Record<Campo, string>;
  tentativas: number;
  correcao?: CorrecaoLeitura;
  fechada?: boolean;
  duvidas?: Duvida[];
}

export const NIVEIS: Record<number, { nome: string; como: string }> = {
  1: { nome: 'curta', como: '1 a 2 frases, só os dados que servem, uma pergunta direta' },
  2: { nome: 'média', como: '3 a 5 frases, com UM dado que não serve pra nada (distrator) e uma palavra de comando que muda tudo (ex.: "aproximadamente", "no mínimo", "justifique")' },
  3: { nome: 'longa', como: 'estilo ENEM/prova de faculdade: um texto de contexto de 5 a 8 frases, dois dados que não servem, e um comando traiçoeiro (ex.: "EXCETO", "é INCORRETO afirmar", "qual NÃO")' },
};

const VAZIO: Record<Campo, string> = { pede: '', da: '', comando: '' };

interface Estado {
  rodadas: Rodada[];
  atual?: QuestaoAtual;
  comecar: (q: Omit<QuestaoAtual, 'respostas' | 'tentativas'>) => void;
  escrever: (c: Campo, texto: string) => void;
  corrigida: (c: CorrecaoLeitura) => void;
  fechar: () => void;
  descartar: () => void;
  /** Guarda a pergunta (sem resposta ainda) ou completa a última com a resposta. */
  perguntar: (p: string) => void;
  responder: (r: string) => void;
}

export const useTreinoLeitura = create<Estado>()(
  persist(
    (set) => ({
      rodadas: [],
      comecar: (q) => set({ atual: { ...q, respostas: { ...VAZIO }, tentativas: 0 } }),
      escrever: (c, texto) => set((s) => (s.atual ? { atual: { ...s.atual, respostas: { ...s.atual.respostas, [c]: texto } } } : {})),
      corrigida: (correcao) => set((s) => (s.atual ? { atual: { ...s.atual, correcao, tentativas: s.atual.tentativas + 1 } } : {})),
      // Fecha a rodada: entra no histórico (as últimas 40) com a última nota.
      fechar: () =>
        set((s) => {
          const a = s.atual;
          if (!a?.correcao) return { atual: undefined };
          const r: Rodada = { em: new Date().toISOString(), topico: a.enunciado.slice(0, 60), nivel: a.nivel, nota: a.correcao.nota, tropeco: a.correcao.tropeco };
          return { atual: { ...a, fechada: true }, rodadas: [...s.rodadas, r].slice(-40) };
        }),
      descartar: () => set({ atual: undefined }),
      perguntar: (p) => set((s) => (s.atual ? { atual: { ...s.atual, duvidas: [...(s.atual.duvidas ?? []), { p }].slice(-8) } } : {})),
      responder: (r) =>
        set((s) => {
          const d = s.atual?.duvidas;
          if (!s.atual || !d?.length) return {};
          return { atual: { ...s.atual, duvidas: [...d.slice(0, -1), { ...d[d.length - 1], r }] } };
        }),
    }),
    { name: 'neural-os.treino-leitura', version: 1 },
  ),
);

export const APROVA = 70;

/** Sobe de nível com 3 leituras boas seguidas no nível atual; desce com 2 ruins seguidas. */
export function nivelAtual(rodadas: Rodada[]): number {
  let nivel = 1;
  let boas = 0;
  let ruins = 0;
  for (const r of rodadas) {
    if (r.nivel !== nivel) continue;
    if (r.nota >= APROVA) {
      boas += 1;
      ruins = 0;
      if (boas >= 3 && nivel < 3) {
        nivel += 1;
        boas = 0;
      }
    } else {
      ruins += 1;
      boas = 0;
      if (ruins >= 2 && nivel > 1) {
        nivel -= 1;
        ruins = 0;
      }
    }
  }
  return nivel;
}

/** Pro professor saber, em toda aula, como a leitura de enunciado dele está indo. */
export function leituraParaIA(): string {
  const { rodadas } = useTreinoLeitura.getState();
  if (!rodadas.length) return '';
  const ult = rodadas.slice(-8);
  const media = Math.round(ult.reduce((s, r) => s + r.nota, 0) / ult.length);
  const leitura = ult.filter((r) => r.tropeco === 'leitura').length;
  return `TREINO DE INTERPRETAÇÃO (o ponto mais fraco dele, confirmado por ele): ${rodadas.length} rodada(s); nas últimas ${ult.length}, nota média de leitura ${media}/100, ${leitura} tropeço(s) de LEITURA. Nível do enunciado agora: ${NIVEIS[nivelAtual(rodadas)].nome}. Quando ele travar numa questão, antes de qualquer conta pergunte o que ela pede.`;
}
