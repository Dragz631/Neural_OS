import type { ViteDevServer } from 'vite';
import { criarArmazem } from './conexoes/armazem.ts';

// Vídeos do professor (Hugo, 14/11/2026): o app busca vídeos de VERDADE no YouTube (a IA
// não sabe links reais; se "lembrar" um, ele pode não existir). Usa a chave grátis da
// YouTube Data API v3 que o Hugo cola no .env.local como YOUTUBE_API_KEY. A chave fica só
// aqui no servidor: nunca vai pro navegador nem aparece em mensagem de erro.
// A cota grátis é limitada por dia, então cada busca fica guardada por 24 h.

export interface VideoYoutube {
  id: string;
  titulo: string;
  canal: string;
  /** Duração em segundos (0 se o YouTube não disse). */
  duracao: number;
  miniatura?: string;
}

const CACHE_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { quando: number; videos: VideoYoutube[] }>();

/** "PT1H2M3S" → segundos. */
function segundosDe(iso: string | undefined): number {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso ?? '');
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

const decodificar = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function buscar(chave: string, q: string): Promise<VideoYoutube[]> {
  const busca = new URL('https://www.googleapis.com/youtube/v3/search');
  for (const [k, v] of Object.entries({ part: 'snippet', type: 'video', maxResults: '8', q, relevanceLanguage: 'pt', regionCode: 'BR', safeSearch: 'strict', videoEmbeddable: 'true', key: chave })) busca.searchParams.set(k, v);
  const r = await fetch(busca, { signal: AbortSignal.timeout(15_000) });
  const j = (await r.json().catch(() => ({}))) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string } } } }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(`YouTube recusou a busca (${r.status}): ${(j.error?.message ?? '').replace(chave, '***').slice(0, 200)}`);
  const base = (j.items ?? []).filter((i) => i.id?.videoId).map((i) => ({ id: i.id!.videoId!, titulo: decodificar(i.snippet?.title ?? ''), canal: decodificar(i.snippet?.channelTitle ?? ''), duracao: 0, miniatura: i.snippet?.thumbnails?.medium?.url }));
  if (!base.length) return [];
  // A busca não traz a duração: uma chamada a mais, barata, pega de todos de uma vez.
  const det = new URL('https://www.googleapis.com/youtube/v3/videos');
  det.searchParams.set('part', 'contentDetails');
  det.searchParams.set('id', base.map((v) => v.id).join(','));
  det.searchParams.set('key', chave);
  const d = await fetch(det, { signal: AbortSignal.timeout(15_000) }).then((x) => x.json()).catch(() => ({}));
  const dur = new Map(((d as { items?: { id: string; contentDetails?: { duration?: string } }[] }).items ?? []).map((i) => [i.id, segundosDe(i.contentDetails?.duration)]));
  return base.map((v) => ({ ...v, duracao: dur.get(v.id) ?? 0 }));
}

export function registrarYoutube(server: ViteDevServer, raiz: string) {
  const armazem = criarArmazem(raiz);
  const chave = async () => (await armazem.lerEnv()).YOUTUBE_API_KEY?.trim() || '';

  server.middlewares.use('/api/youtube/estado', async (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ temChave: !!(await chave()) }));
  });

  server.middlewares.use('/api/youtube/busca', async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const q = new URL(req.url ?? '', 'http://x').searchParams.get('q')?.trim().slice(0, 120) ?? '';
    const k = await chave();
    if (!k) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ erro: 'sem-chave' }));
    }
    if (!q) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ erro: 'sem busca' }));
    }
    const guardado = cache.get(q.toLowerCase());
    if (guardado && Date.now() - guardado.quando < CACHE_MS) return res.end(JSON.stringify({ videos: guardado.videos }));
    try {
      const videos = await buscar(k, q);
      cache.set(q.toLowerCase(), { quando: Date.now(), videos });
      res.end(JSON.stringify({ videos }));
    } catch (e) {
      res.statusCode = 502;
      res.end(JSON.stringify({ erro: e instanceof Error ? e.message.replace(k, '***') : 'falhou' }));
    }
  });
}
