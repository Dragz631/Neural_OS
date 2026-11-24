import { aprendizParaIA } from '../../store/aprendiz';
import { useConexoes } from '../../store/conexoes';
import { NIVEIS, type Campo, type CorrecaoLeitura, type Veredito } from '../../store/treinoLeitura';
import { asScore, asString, asStrings, chatJSON } from './client';
import { PROFESSOR } from './persona';
import type { TopicContext } from './professor';

// Treino de interpretação: o professor escreve um enunciado (sem resolver) e corrige SÓ a leitura.

const sistema = () => `${PROFESSOR}\n${aprendizParaIA()}\nAgora você treina INTERPRETAÇÃO DE ENUNCIADO, a maior dificuldade dele (ele mesmo disse). Aqui ninguém resolve a questão: o treino é ler.`;

export async function gerarEnunciado(ctx: TopicContext, nivel: number, signal?: AbortSignal): Promise<string> {
  const n = NIVEIS[nivel] ?? NIVEIS[1];
  return chatJSON(
    [
      { role: 'system', content: sistema() },
      {
        role: 'user',
        content: `Matéria: ${ctx.subject?.name ?? 'não informada'}. Tópico: ${ctx.topic.title}.
Escreva UMA questão de prova sobre este tópico, do tamanho "${n.nome}": ${n.como}.
Ela tem que ter: o que se pede (claro pra quem lê com atenção), os dados necessários e uma palavra que manda no que fazer.
NÃO resolva e NÃO dê dica. Português do Brasil, como numa prova de verdade.
Formato JSON: {"enunciado":"a questão inteira"}`,
      },
    ],
    (raw) => {
      const e = asString((raw as Record<string, unknown>)?.enunciado, 'enunciado').trim();
      if (e.length < 20) throw new Error('o professor não escreveu a questão');
      return e.slice(0, 2500);
    },
    signal,
  );
}

const VEREDITOS: Veredito[] = ['certo', 'quase', 'errado'];
const CAMPOS: Campo[] = ['pede', 'da', 'comando'];

export async function corrigirLeitura(enunciado: string, respostas: Record<Campo, string>, tentativa: number, signal?: AbortSignal): Promise<CorrecaoLeitura> {
  return chatJSON(
    [
      { role: 'system', content: sistema() },
      {
        role: 'user',
        content: `Questão:
"""
${enunciado}
"""
A leitura do aluno (tentativa ${tentativa + 1}), com as palavras dele:
- O que a questão PEDE: ${respostas.pede || '(vazio)'}
- O que ela DÁ (dados que servem): ${respostas.da || '(vazio)'}
- A palavra que MANDA (comando, pegadinha): ${respostas.comando || '(vazio)'}

Corrija SÓ a leitura, não a matéria. Regras:
- Não interprete por ele. A "dica" de cada campo aponta ONDE reler ("releia a última frase", "tem um número que não serve pra nada") ou faz uma pergunta curta; nunca escreve a resposta certa.
- "quase" quando a ideia está lá mas faltou um pedaço (ex.: viu o que pede mas não a unidade ou o "aproximadamente").
- Dado que não serve listado como útil é erro de leitura: diga que um dos dados é distrator, sem dizer qual.
- "tropeco": "leitura" se ele não viu o que estava escrito, "conteudo" se leu certo mas faltou a matéria pra saber o que fazer, "nenhum" se leu bem.
- "palavrasChave": as palavras ou expressões EXATAS do enunciado (copiadas igualzinho) que mandam no que fazer.
- "fala": fale COM ele ("você"), 1 a 2 frases, começa pelo que ele leu bem. NUNCA diga na fala o que a questão pede nem qual é o dado certo: isso é o que ele tem que achar.
- "errado" quando ele entendeu outra coisa (ex.: "quanto sobrou" quando a questão quer "quanto foi usado"); "quase" só quando falta um pedaço.
- Se ele escreveu uma PERGUNTA dentro de um campo (ex.: "o que é distrator?"), responda em "duvida": 1 a 3 frases que explicam o conceito com um exemplo de OUTRA questão, sem resolver a leitura desta. Sem pergunta, omita "duvida".
- "modelo": OBRIGATÓRIO, a SUA leitura dos 3 campos, curta (o app só mostra depois que ele tentar de novo).
Formato JSON: {"nota":0-100,"campos":{"pede":{"veredito":"certo|quase|errado","dica":"..."},"da":{...},"comando":{...}},"palavrasChave":["..."],"tropeco":"leitura|conteudo|nenhum","fala":"...","modelo":{"pede":"...","da":"...","comando":"..."}}`,
      },
    ],
    (raw) => {
      const o = (raw ?? {}) as Record<string, unknown>;
      const campos = (o.campos ?? {}) as Record<string, Record<string, unknown> | undefined>;
      const modelo = (o.modelo ?? {}) as Record<string, unknown>;
      const ler = (c: Campo) => {
        const v = campos[c] ?? {};
        return { veredito: VEREDITOS.includes(v.veredito as Veredito) ? (v.veredito as Veredito) : 'errado', dica: typeof v.dica === 'string' ? v.dica.trim().slice(0, 300) : '' };
      };
      const tropeco = o.tropeco === 'leitura' || o.tropeco === 'conteudo' ? o.tropeco : 'nenhum';
      return {
        nota: asScore(o.nota),
        campos: Object.fromEntries(CAMPOS.map((c) => [c, ler(c)])) as CorrecaoLeitura['campos'],
        // Só grifa o que existe mesmo no enunciado.
        palavrasChave: asStrings(o.palavrasChave)
          .map((p) => p.trim())
          .filter((p) => p.length > 1 && enunciado.toLowerCase().includes(p.toLowerCase()))
          .slice(0, 6),
        tropeco,
        fala: typeof o.fala === 'string' ? o.fala.trim().slice(0, 400) : '',
        modelo: Object.fromEntries(CAMPOS.map((c) => [c, typeof modelo[c] === 'string' ? (modelo[c] as string).trim().slice(0, 300) : ''])) as CorrecaoLeitura['modelo'],
        ...(typeof o.duvida === 'string' && o.duvida.trim() ? { duvida: o.duvida.trim().slice(0, 600) } : {}),
      };
    },
    signal,
    // Corrigir leitura sem entregar a resposta pede o modelo mais forte (no leve, ele entregava).
    useConexoes.getState().motores.dificil ? 'dificil' : 'professor',
  );
}

/** Dúvida no meio do treino ("o que é distrator?"): resposta curta, sem fazer a leitura por ele. */
export async function responderDuvida(enunciado: string, respostas: Record<Campo, string>, pergunta: string, antes: { p: string; r?: string }[], signal?: AbortSignal): Promise<string> {
  const conversa = antes
    .filter((d) => d.r)
    .slice(-3)
    .map((d) => `Aluno: ${d.p}\nVocê: ${d.r}`)
    .join('\n');
  return chatJSON(
    [
      { role: 'system', content: sistema() },
      {
        role: 'user',
        content: `Ele está no treino de leitura desta questão:
"""
${enunciado}
"""
O que ele escreveu até agora: pede = ${respostas.pede || '(vazio)'}; dá = ${respostas.da || '(vazio)'}; manda = ${respostas.comando || '(vazio)'}.
${conversa ? `Dúvidas anteriores:\n${conversa}\n` : ''}A dúvida dele agora: ${pergunta}

Responda CURTO (1 a 4 frases), falando com ele ("você"), com um exemplo de OUTRA situação quando ajudar.
Explique o conceito ou a palavra que ele perguntou. NÃO faça a leitura desta questão por ele (não diga o que ela pede, quais dados servem nem qual é o distrator); no máximo aponte onde reler.
Formato JSON: {"resposta":"..."}`,
      },
    ],
    (raw) => {
      const r = (raw as Record<string, unknown>)?.resposta;
      if (typeof r !== 'string' || !r.trim()) throw new Error('o professor não respondeu');
      return r.trim().slice(0, 700);
    },
    signal,
    useConexoes.getState().motores.dificil ? 'dificil' : 'professor',
  );
}
