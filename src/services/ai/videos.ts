import type { Lesson, VideoDaAula } from '../../domain/types';
import { chatJSON } from './client';
import { PROFESSOR } from './persona';

// O professor escolhe os vídeos da aula entre resultados REAIS do YouTube (a busca é do
// servidor, com a chave do aluno). Ele só escolhe pelo número da lista: não inventa link.

export interface Candidato {
  id: string;
  titulo: string;
  canal: string;
  duracao: number;
}

export class SemChaveYoutube extends Error {}

/** Busca no servidor (que tem a chave). Sem chave: lança SemChaveYoutube. */
export async function buscarNoYoutube(q: string, signal?: AbortSignal): Promise<Candidato[]> {
  const r = await fetch(`/api/youtube/busca?q=${encodeURIComponent(q)}`, { signal });
  const j = (await r.json().catch(() => ({}))) as { videos?: Candidato[]; erro?: string };
  if (j.erro === 'sem-chave') throw new SemChaveYoutube('sem chave do YouTube');
  if (!r.ok) throw new Error(j.erro ?? 'a busca no YouTube falhou');
  return j.videos ?? [];
}

const minutos = (s: number) => (s ? `${Math.floor(s / 60)}min${s % 60 ? ` ${s % 60}s` : ''}` : '?');

export async function escolherVideos(topico: string, aula: Lesson, candidatos: Candidato[], signal?: AbortSignal): Promise<VideoDaAula[]> {
  if (!candidatos.length) return [];
  const lista = candidatos.map((c, i) => `${i + 1}. "${c.titulo}" — canal ${c.canal} — ${minutos(c.duracao)}`).join('\n');
  return chatJSON(
    [
      { role: 'system', content: PROFESSOR },
      {
        role: 'user',
        content: `Tópico: ${topico}. A aula que você deu:
"""
${aula.explanation.slice(0, 1500)}
"""
Vídeos REAIS que a busca achou no YouTube:
${lista}
Escolha de 1 a 3 que mais ajudam ESTE aluno a entender esta aula: em português, explicação clara, de canal confiável (professor, canal educativo), de preferência entre 3 e 20 minutos. Descarte clickbait, música, vídeo fora do assunto ou longo demais.
Responda só com o número da lista (não invente vídeo) e 1 frase de por quê.
Formato JSON: {"escolhidos":[{"n":1,"porque":"..."}]}`,
      },
    ],
    (raw) => {
      const o = (raw ?? {}) as { escolhidos?: { n?: unknown; porque?: unknown }[] };
      const vistos = new Set<number>();
      return (Array.isArray(o.escolhidos) ? o.escolhidos : [])
        .map((e) => ({ n: Number(e?.n), porque: typeof e?.porque === 'string' ? e.porque.trim().slice(0, 200) : '' }))
        .filter((e) => Number.isInteger(e.n) && e.n >= 1 && e.n <= candidatos.length && !vistos.has(e.n) && vistos.add(e.n))
        .slice(0, 3)
        .map((e) => ({ ...candidatos[e.n - 1], porque: e.porque }));
    },
    signal,
    'leve',
  );
}
