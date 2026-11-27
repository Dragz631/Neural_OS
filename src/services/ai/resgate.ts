import type { PlanoResgate } from '../../domain/resgate';
import { aprendizParaIA } from '../../store/aprendiz';
import { useConexoes } from '../../store/conexoes';
import { asString, asStrings, chatJSON } from './client';
import { PROFESSOR } from './persona';

// Triagem da véspera: o que dá mais nota no tempo que ele tem. Motor difícil (é a decisão que
// mais importa no resgate); sem ele, o do professor.

const motor = () => (useConexoes.getState().motores.dificil ? 'dificil' : 'professor');

export interface PedidoResgate {
  materia: string;
  prova: string;
  minutos: number;
  /** Os slides/listas importados da matéria. */
  fontes: { titulo: string; texto: string }[];
  /** Itens da trilha e tópicos que já existem (pra casar nomes). */
  topicos: string[];
  /** O que ele já provou. */
  provados: string[];
}

export async function montarResgate(p: PedidoResgate, signal?: AbortSignal): Promise<PlanoResgate> {
  const porFonte = Math.max(2500, Math.floor(36000 / Math.max(1, p.fontes.length)));
  const fontes = p.fontes.map((f) => `### ${f.titulo}\n${f.texto.slice(0, porFonte)}`).join('\n\n');
  const util = Math.max(30, p.minutos - 10);
  return chatJSON(
    [
      {
        role: 'system',
        content: `${PROFESSOR}\n${aprendizParaIA()}\nAgora você é o professor que SALVA o aluno na véspera da prova. Ele não sabe quase nada da matéria e tem ${p.minutos} minutos hoje. Seu trabalho: triagem honesta do que dá mais nota, cortar o resto sem culpa, e um plano que caiba no tempo de verdade.`,
      },
      {
        role: 'user',
        content: `Matéria: ${p.materia}. Prova: "${p.prova}", AMANHÃ. Tempo dele hoje: ${p.minutos} min (os blocos somam NO MÁXIMO ${util} min; o resto é pausa e a folha final).
Material da matéria (slides e listas que ele importou). Use SÓ isto pra decidir o que cai; lista de exercícios é a melhor pista do estilo da prova:
"""
${fontes || '(nenhum slide importado: use o nome da matéria e os tópicos abaixo)'}
"""
Tópicos/trilha que já existem no app (use estes nomes no "titulo" quando servir): ${p.topicos.join('; ') || '(nenhum)'}.
Já provado por ele: ${p.provados.join('; ') || 'nada'}.

Regras:
- 3 a 6 blocos de 15 a 35 min, na ordem certa: a base que destrava as outras primeiro (ex.: espaço amostral antes de probabilidade condicional).
- Escolha o que MAIS aparece no material e na lista e o básico que garante a maioria dos pontos. Profundidade só onde dá nota.
- "saberFazer": um objetivo que dá pra conferir ("calcular a média e a mediana de uma lista e dizer qual o outlier puxa"), nunca "entender X".
- "porque": cite o slide ou a questão da lista de onde isso sai.
- "pegadinha": o erro que mais derruba nesse assunto em prova.
- "deixaPraLa": o que fica de fora hoje (de verdade, com o nome do assunto), pra ele não se culpar.
- "formulas": de 4 a 10 linhas curtas "nome: fórmula (quando usar)".
- "estrategia": UMA frase dizendo a lógica do plano.
Formato JSON: {"estrategia":"...","blocos":[{"titulo":"...","minutos":25,"porque":"...","saberFazer":"...","pegadinha":"..."}],"deixaPraLa":["..."],"formulas":["..."]}`,
      },
    ],
    (raw) => {
      const o = (raw ?? {}) as Record<string, unknown>;
      const lista = Array.isArray(o.blocos) ? o.blocos : [];
      const blocos = lista
        .map((x) => {
          const b = (x ?? {}) as Record<string, unknown>;
          const min = Number(b.minutos);
          return {
            titulo: typeof b.titulo === 'string' ? b.titulo.trim().slice(0, 90) : '',
            minutos: Number.isFinite(min) ? Math.round(Math.min(45, Math.max(10, min))) : 20,
            porque: typeof b.porque === 'string' ? b.porque.trim().slice(0, 600) : '',
            saberFazer: typeof b.saberFazer === 'string' ? b.saberFazer.trim().slice(0, 600) : '',
            pegadinha: typeof b.pegadinha === 'string' ? b.pegadinha.trim().slice(0, 600) : '',
          };
        })
        .filter((b) => b.titulo && b.saberFazer)
        .slice(0, 6);
      if (blocos.length < 2) throw new Error('o professor não conseguiu montar o plano');
      // O tempo é o limite: se passou, corta do fim (o mais importante vem primeiro).
      while (blocos.length > 2 && blocos.reduce((n, b) => n + b.minutos, 0) > util) blocos.pop();
      return {
        estrategia: asString(o.estrategia, 'estrategia').trim().slice(0, 700),
        blocos,
        deixaPraLa: asStrings(o.deixaPraLa).slice(0, 10),
        formulas: asStrings(o.formulas).slice(0, 12),
      };
    },
    signal,
    motor(),
  );
}

/** A folha de 1 página pra ler antes da prova (e de consulta, se puder). */
export async function folhaDeRevisao(materia: string, plano: PlanoResgate, signal?: AbortSignal): Promise<string> {
  return chatJSON(
    [
      { role: 'system', content: `${PROFESSOR}\nVocê escreve a folha de revisão de UMA página pra ler na manhã da prova.` },
      {
        role: 'user',
        content: `Matéria: ${materia}. O que ele estudou hoje (blocos): ${plano.blocos.map((b) => `${b.titulo} (saber fazer: ${b.saberFazer}; pegadinha: ${b.pegadinha})`).join(' | ')}.
Fórmulas do plano: ${plano.formulas.join(' | ')}.
Escreva a folha em texto simples (sem markdown pesado), um bloco por assunto, assim:
▸ ASSUNTO
  fórmula / regra
  quando usar: ...
  mini-exemplo: (números pequenos, a conta em passos)
  ⚠️ pegadinha: ...
No fim, 3 linhas "Na hora da prova": ler o enunciado e dizer o que pede, o que dá e a palavra que manda; conferir a unidade; se travar, pular e voltar.
Formato JSON: {"folha":"o texto inteiro"}`,
      },
    ],
    (raw) => {
      const f = (raw as Record<string, unknown>)?.folha;
      if (typeof f !== 'string' || f.trim().length < 80) throw new Error('o professor não escreveu a folha');
      return f.trim().slice(0, 6000);
    },
    signal,
    motor(),
  );
}
