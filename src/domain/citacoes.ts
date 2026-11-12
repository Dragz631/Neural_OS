// Citação conferida (ideia do DeepTutor, adaptada; Hugo, 12/11/2026). Quando a aula usa os
// slides da faculdade, o professor diz de qual slide tirou cada coisa e COPIA o trecho.
// O app procura esse trecho no texto real do slide: achou igual = conferido; parecido =
// quase; não achou = pode ser invenção (o professor "lembrou" de algo que o slide não diz).

export type Conferencia = 'exata' | 'parecida' | 'nao-achei' | 'sem-slide';

export interface Citacao {
  slide: string;
  trecho: string;
  /** O que na aula veio daí. */
  usei?: string;
  conferida?: Conferencia;
}

const MAX_CITACOES = 6;
const curto = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** Lê as citações que o professor mandou (lixo some). */
export function lerCitacoes(bruto: unknown): Citacao[] {
  if (!Array.isArray(bruto)) return [];
  return bruto
    .slice(0, MAX_CITACOES)
    .map((c) => {
      const o = (c ?? {}) as Record<string, unknown>;
      return { slide: curto(o.slide, 120), trecho: curto(o.trecho, 400), usei: curto(o.usei_para ?? o.usei, 200) || undefined };
    })
    .filter((c) => c.slide && c.trecho.split(/\s+/).length >= 3);
}

/** Sem acento, sem pontuação, palavra quebrada no fim da linha do PDF juntada ("con-\njunto"), sem letra solta (é, o, Ω). */
const normal = (s: string) =>
  s
    .replace(/(\p{L})-\s*\n\s*(\p{L})/gu, '$1$2')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((p) => p.length > 1 || /\d/.test(p))
    .join(' ')
    .trim();

const trigramas = (palavras: string[]) => {
  const out: string[] = [];
  for (let i = 0; i + 2 < palavras.length; i++) out.push(palavras.slice(i, i + 3).join(' '));
  return out;
};

/** Confere um trecho dentro do texto do slide. */
export function conferirTrecho(trecho: string, textoDoSlide: string): Exclude<Conferencia, 'sem-slide'> {
  const t = normal(trecho);
  const s = normal(textoDoSlide);
  if (!t || !s) return 'nao-achei';
  if (s.includes(t)) return 'exata';
  // Parecida: a maior parte dos pedaços de 3 palavras do trecho está no slide (PDF quebra linha, troca hífen…).
  const tri = trigramas(t.split(' '));
  if (!tri.length) return 'nao-achei';
  const achados = tri.filter((g) => s.includes(g)).length;
  return achados / tri.length >= 0.6 ? 'parecida' : 'nao-achei';
}

/** Acha o slide pelo nome (sem acento/maiúscula; "Probabilidade" acha "Probabilidade.pdf"). */
export function acharSlide<T extends { titulo: string }>(slides: T[], nome: string): T | undefined {
  const n = normal(nome).replace(/\bpdf\b/g, '').trim();
  return slides.find((s) => normal(s.titulo).replace(/\bpdf\b/g, '').trim() === n) ?? slides.find((s) => normal(s.titulo).includes(n) || n.includes(normal(s.titulo).replace(/\bpdf\b/g, '').trim()));
}

/** Confere todas as citações contra os slides guardados da matéria. */
export function conferirCitacoes(citacoes: Citacao[], slides: { titulo: string; texto: string }[]): Citacao[] {
  return citacoes.map((c) => {
    const slide = acharSlide(slides, c.slide);
    return { ...c, conferida: slide ? conferirTrecho(c.trecho, slide.texto) : 'sem-slide' };
  });
}
