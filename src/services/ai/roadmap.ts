import { validarAdaptacao, validarRoadmap, type Adaptacao, type ConversaTrilha, type Roadmap } from '../../domain/roadmap';
export type { ConversaTrilha };
import { aprendizParaIA } from '../../store/aprendiz';
import { chatJSON } from './client';
import { PROFESSOR } from './persona';

// O professor monta o roadmap da matéria, no jeito do roadmap.sh: poucas etapas
// na espinha, e de cada uma saem os assuntos (essencial / opcional / escolha um).

export interface PedidoRoadmap {
  materia: string;
  objetivo?: string;
  /** Tópicos que o aluno já tem nesta matéria: o roadmap deve reaproveitar esses nomes. */
  topicosAtuais: string[];
  /** Os slides do NotebookLM da matéria (título + começo do texto): o roadmap cobre o que a faculdade dá. */
  slides?: { titulo: string; trecho: string }[];
  /** O que ele respondeu antes da trilha (Hugo, 12/11: sem isso a trilha de Geografia saiu genérica). */
  conversa?: ConversaTrilha;
  /** Refazer com pedido ("mais básico", "foca em mapas"): a trilha atual é a base. */
  refazer?: { pedido: string; atual: Roadmap };
}

const blocoConversa = (c?: ConversaTrilha) => {
  if (!c || !(c.objetivo || c.sabe || c.interesse)) return '';
  return `O QUE O ALUNO TE CONTOU ANTES (monte a trilha EM CIMA disso, é o fio condutor):
${c.objetivo ? `- Pra que ele quer: ${c.objetivo}\n` : ''}${c.sabe ? `- O que ele já sabe: ${c.sabe}\n` : ''}${c.interesse ? `- O que mais interessa a ele: ${c.interesse}\n` : ''}Comece de onde ele está (se não sabe nada, a 1ª etapa é bem concreta, do dia a dia). Os interesses dele aparecem logo nas primeiras etapas, não só no fim.
`;
};

const blocoSlides = (slides?: { titulo: string; trecho: string }[]) =>
  slides?.length
    ? `SLIDES DA FACULDADE DELE (NotebookLM). Cubra o que estes slides ensinam, com os nomes que eles usam:\n${slides
        .slice(0, 12)
        .map((s) => `- "${s.titulo}": ${s.trecho.replace(/\s+/g, ' ').slice(0, 500)}`)
        .join('\n')}\n`
    : '';

/**
 * Chegaram slides novos: o professor diz SÓ o que acrescentar no roadmap que já existe
 * (itens em etapas existentes ou etapas novas). Nunca reescreve nem apaga.
 */
export async function adaptarRoadmap(p: { materia: string; roadmap: Roadmap; topicosAtuais: string[]; novos: { titulo: string; trecho: string }[] }, signal?: AbortSignal): Promise<Adaptacao> {
  const atual = p.roadmap.etapas.map((e, i) => `${i + 1}. ${e.titulo}: ${e.itens.map((it) => it.titulo).join(', ')}`).join('\n');
  return chatJSON(
    [
      { role: 'system', content: PROFESSOR },
      {
        role: 'user',
        content: `O aluno já tem este ROADMAP de "${p.materia}":
${atual}
${p.topicosAtuais.length ? `Tópicos que ele já criou: ${p.topicosAtuais.slice(0, 40).join('; ')}.\n` : ''}
Chegaram SLIDES NOVOS da faculdade dele:
${p.novos.map((s) => `- "${s.titulo}": ${s.trecho.replace(/\s+/g, ' ').slice(0, 1500)}`).join('\n')}

Diga SÓ o que precisa ACRESCENTAR pro roadmap cobrir esses slides. Não repita o que já está lá, não apague nada, não reescreva.
- Assunto que cabe numa etapa existente: vai em "acrescimos" (use o título EXATO da etapa).
- Assunto que é um bloco novo: vai em "novasEtapas", com "depoisDe" = título exato da etapa existente que vem antes (vazio = no fim).
- Itens com título curto em português e "tipo": essencial | opcional | alternativa.
Formato JSON:
{"acrescimos":[{"etapa":"...","itens":[{"titulo":"...","tipo":"essencial"}]}],"novasEtapas":[{"titulo":"...","porque":"...","depoisDe":"...","itens":[{"titulo":"...","tipo":"essencial"}]}]}`,
      },
    ],
    (raw) => validarAdaptacao(raw),
    signal,
  );
}

export async function gerarRoadmap(p: PedidoRoadmap, signal?: AbortSignal): Promise<Roadmap> {
  const refazer = p.refazer
    ? `REFAÇA a trilha atual mudando o que o aluno pediu: "${p.refazer.pedido}". Trilha atual:\n${p.refazer.atual.etapas.map((e, i) => `${i + 1}. ${e.titulo}: ${e.itens.map((it) => it.titulo).join(', ')}`).join('\n')}\n`
    : '';
  return chatJSON(
    [
      { role: 'system', content: `${PROFESSOR}\n${aprendizParaIA()}` },
      {
        role: 'user',
        content: `Monte o ROADMAP de estudo de "${p.materia}"${p.objetivo ? ` (pra quê: ${p.objetivo})` : ''}, no estilo do roadmap.sh: um caminho completo, do zero até dominar, que a pessoa lê de cima pra baixo.
${blocoConversa(p.conversa)}${refazer}${p.topicosAtuais.length ? `Tópicos que o aluno já criou (aproveite estes nomes quando o assunto for o mesmo; se um deles é uma LISTA de interesses, tipo "a, b e c", não vire item: espalhe os assuntos pelas etapas certas): ${p.topicosAtuais.slice(0, 40).join('; ')}.\n` : ''}${blocoSlides(p.slides)}Regras:
- TUDO em português do Brasil (títulos de etapa e de item). Nada de termo em inglês misturado.
- NA RISCA: o conteúdo é o certo da matéria, sem buraco. Todo pré-requisito vem ANTES de quem depende dele. Se o objetivo é prova (escola, faculdade, ENEM, concurso), cubra tudo que costuma cair, na ordem de dependência. Cada etapa fecha com um item de "aplicar": resolver questões ou situações reais daquele assunto.
- É pra ESTE aluno, não um currículo genérico de faculdade. Ferramenta ou sistema de profissional (software, padrões técnicos, siglas de especialista) só entra se o objetivo dele pedir; senão fica de fora ou, no máximo, "opcional" na última etapa.
- De 6 a 12 etapas, na ordem de aprendizado (a espinha). Título curto, em português.
- Em cada etapa, de 2 a 6 itens (os assuntos de lado). Cada item: "titulo" curto e "tipo":
  "essencial" = tem que aprender; "opcional" = bom saber, pode deixar pra depois; "alternativa" = escolha UMA entre as alternativas da etapa (ex.: duas ferramentas que servem pro mesmo fim).
- "porque": 1 frase dizendo por que a etapa vem neste ponto.
- Varie os tipos como o roadmap.sh faz: do meio pra frente, quase toda etapa tem algum "opcional" (aprofundamento) e, quando houver ferramentas ou caminhos que servem pro mesmo fim, marque-os "alternativa" (ex.: dois bancos de dados, duas bibliotecas). No total, pelo menos um terço dos itens NÃO deve ser "essencial".
- Seja completo no que importa e cortado no que é enfeite. Nada de itens repetidos entre etapas.
Formato JSON:
{"objetivo":"...","etapas":[{"titulo":"...","porque":"...","itens":[{"titulo":"...","tipo":"essencial"}]}]}`,
      },
    ],
    (raw) => validarRoadmap(raw, p.materia),
    signal,
  );
}

const REVISOR = `Você é o PROFESSOR REVISOR: um segundo especialista que confere a trilha de estudo que outro professor montou, antes de o aluno usar. Seja exigente e honesto.`;

/**
 * Trilha "na risca" (Hugo, 14/11/2026): uma segunda passada confere a trilha antes de salvar.
 * Corrige buraco, pré-requisito fora de ordem, item fora do objetivo, repetição e termo em inglês.
 * Se a revisão falhar ou vier quebrada, fica a trilha original (nunca piora).
 */
export async function revisarRoadmap(r: Roadmap, conversa: ConversaTrilha | undefined, signal?: AbortSignal): Promise<Roadmap> {
  const atual = r.etapas.map((e, i) => `${i + 1}. ${e.titulo} — ${e.itens.map((it) => `${it.titulo} [${it.tipo}]`).join('; ')}`).join('\n');
  try {
    return await chatJSON(
      [
        { role: 'system', content: `${PROFESSOR}\n${REVISOR}` },
        {
          role: 'user',
          content: `Trilha de "${r.materia}"${r.objetivo ? ` (objetivo: ${r.objetivo})` : ''}:
${atual}
${blocoConversa(conversa)}
Confira e corrija:
1. Falta algum assunto essencial pra esse objetivo? (buraco)
2. Algum pré-requisito vem DEPOIS de quem precisa dele? (ordem)
3. Tem item fora do objetivo do aluno, técnico demais pro nível dele, repetido ou em inglês?
4. Cada etapa fecha com algo de aplicar (questões/situações)?
Devolva a trilha INTEIRA já corrigida (mesmo formato) e a lista do que você mudou, em frases curtas. Se estava certa, "mudancas" vazia e a mesma trilha.
Formato JSON:
{"mudancas":["..."],"objetivo":"...","etapas":[{"titulo":"...","porque":"...","itens":[{"titulo":"...","tipo":"essencial"}]}]}`,
        },
      ],
      (raw) => {
        const o = (raw ?? {}) as Record<string, unknown>;
        const corrigida = validarRoadmap(raw, r.materia);
        const mudancas = (Array.isArray(o.mudancas) ? o.mudancas : []).filter((m): m is string => typeof m === 'string' && !!m.trim()).map((m) => m.trim().slice(0, 160)).slice(0, 8);
        return { ...corrigida, objetivo: corrigida.objetivo ?? r.objetivo, conferida: mudancas };
      },
      signal,
    );
  } catch (e) {
    if (signal?.aborted) throw e;
    return r; // revisão falhou: fica a original, sem selo
  }
}
