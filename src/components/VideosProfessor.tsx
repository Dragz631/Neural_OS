import { useEffect, useState } from 'react';
import { Pin, PinOff, PlaySquare, Sparkles, X } from 'lucide-react';
import type { Lesson, Topic } from '../domain/types';
import { cn } from '../lib/utils';
import { buscarNoYoutube, escolherVideos, type Candidato } from '../services/ai/videos';
import { useIALigada } from '../store/conexoes';
import { useStudy } from '../store/study';
import { rodarTarefa, useTarefa } from '../store/tarefas';
import { Button } from './ui';

// Vídeos do professor (Hugo, 14/11/2026): o professor escolhe 1 a 3 vídeos REAIS do YouTube
// pra aula, e eles tocam numa telinha. "Fixar ao lado" deixa o vídeo flutuando enquanto
// ele lê o quadro e escreve na lousa. Precisa da chave grátis do YouTube no .env.local.

const minutos = (s: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '');

/** Procura e deixa o professor escolher (tarefa: trocar de aba não cancela). */
function procurarVideos(topic: Topic) {
  void rodarTarefa(`videos:${topic.id}`, { rotulo: `Professor escolhendo vídeos de ${topic.title}`, aba: 'professor', topicId: topic.id }, async (signal) => {
    const aula = useStudy.getState().topics.find((t) => t.id === topic.id)?.lesson;
    if (!aula) return;
    const buscas = (aula.videoSearches.length ? aula.videoSearches : [topic.title]).slice(0, 2);
    const vistos = new Set<string>();
    const candidatos: Candidato[] = [];
    for (const q of buscas) for (const v of await buscarNoYoutube(q, signal)) if (!vistos.has(v.id) && vistos.add(v.id)) candidatos.push(v);
    if (!candidatos.length) throw new Error('o YouTube não achou vídeo pra esta aula');
    const videos = await escolherVideos(topic.title, aula, candidatos.slice(0, 12), signal);
    if (!videos.length) throw new Error('o professor não achou um vídeo bom nos resultados');
    const agora = useStudy.getState().topics.find((t) => t.id === topic.id)?.lesson;
    if (agora) useStudy.getState().updateTopic(topic.id, { lesson: { ...agora, videos } });
  });
}

export function VideosProfessor({ topic, lesson }: { topic: Topic; lesson: Lesson }) {
  const aiOn = useIALigada();
  const { rodando, erro, limpar } = useTarefa(`videos:${topic.id}`);
  const [temChave, setTemChave] = useState<boolean>();
  const [fixado, setFixado] = useState<string>();
  useEffect(() => {
    void fetch('/api/youtube/estado')
      .then((r) => r.json())
      .then((j: { temChave?: boolean }) => setTemChave(!!j.temChave))
      .catch(() => setTemChave(false));
  }, []);
  const videos = lesson.videos ?? [];
  const semChave = temChave === false || (erro ?? '').includes('sem chave');

  return (
    <div className="mt-4 space-y-2">
      <p className="fonte-titulo flex items-center gap-2 text-[10px] uppercase tracking-[0.25em] text-accent">
        <PlaySquare size={13} /> Vídeos do professor
      </p>
      {videos.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {videos.map((v) => (
            <div key={v.id} className="space-y-1.5 rounded border border-line bg-panel p-2">
              {fixado !== v.id && (
                <div className="aspect-video overflow-hidden rounded bg-black">
                  <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${v.id}`} title={v.titulo} allow="encrypted-media; picture-in-picture; fullscreen" loading="lazy" />
                </div>
              )}
              <p className="text-sm font-bold leading-snug text-fg">{v.titulo}</p>
              <p className="text-[11px] text-muted">
                {v.canal}
                {v.duracao ? ` · ${minutos(v.duracao)}` : ''}
              </p>
              {v.porque && <p className="text-xs text-info">"{v.porque}"</p>}
              <button type="button" onClick={() => setFixado(fixado === v.id ? undefined : v.id)} className="flex items-center gap-1 text-[11px] text-muted hover:text-accent">
                {fixado === v.id ? <PinOff size={12} /> : <Pin size={12} />} {fixado === v.id ? 'Soltar' : 'Fixar ao lado enquanto estudo'}
              </button>
            </div>
          ))}
        </div>
      ) : semChave ? (
        <GuiaChave />
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded border border-line bg-panel p-3 text-xs">
          <span className="min-w-0 flex-1 text-muted">O professor procura no YouTube e escolhe de 1 a 3 vídeos bons pra esta aula (em português, de canal confiável).</span>
          <Button
            disabled={!aiOn || rodando}
            onClick={() => {
              limpar();
              procurarVideos(topic);
            }}
          >
            <Sparkles size={13} /> {rodando ? 'Procurando…' : 'Escolhe os vídeos'}
          </Button>
          {erro && <p className="w-full text-warn">{erro}</p>}
        </div>
      )}
      {fixado && (
        <div className="fixed bottom-[calc(var(--barra-abas)+1rem)] left-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-accent/60 bg-panel shadow-2xl">
          <div className="flex items-center justify-between px-2 py-1 text-[10px] text-muted">
            <span className="truncate">{videos.find((v) => v.id === fixado)?.titulo}</span>
            <button type="button" onClick={() => setFixado(undefined)} className="hover:text-fg" title="Soltar">
              <X size={13} />
            </button>
          </div>
          <div className={cn('aspect-video bg-black')}>
            <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${fixado}?autoplay=1`} title="Vídeo fixado" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" />
          </div>
        </div>
      )}
    </div>
  );
}

/** Passo a passo da chave grátis do YouTube (quem cria e cola é o aluno; o app nunca mostra a chave). */
function GuiaChave() {
  return (
    <div className="space-y-2 rounded border border-info/50 bg-info/5 p-3 text-xs leading-relaxed">
      <p className="text-sm text-fg">
        <b className="text-info">Pra o professor achar vídeos de verdade</b>, falta a chave grátis do YouTube (uma vez só, uns 5 minutos):
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-muted">
        <li>
          Abra <b className="text-fg">console.cloud.google.com</b> e entre com a sua conta Google.
        </li>
        <li>Crie um projeto (qualquer nome, ex.: "Neural-OS").</li>
        <li>
          Em <b className="text-fg">APIs e serviços → Biblioteca</b>, procure <b className="text-fg">YouTube Data API v3</b> e clique em <b className="text-fg">Ativar</b>.
        </li>
        <li>
          Em <b className="text-fg">APIs e serviços → Credenciais → Criar credenciais → Chave de API</b>. Copie a chave.
        </li>
        <li>Recomendado: clique em "Restringir chave" e deixe só a YouTube Data API v3.</li>
        <li>
          Abra o arquivo <b className="text-fg">.env.local</b> na pasta do app e acrescente uma linha: <code className="text-fg">YOUTUBE_API_KEY=</code> e a chave logo depois. Salve. Não precisa reiniciar.
        </li>
      </ol>
      <p className="text-[11px] text-muted">A chave fica só no seu PC (o .env.local não vai pro GitHub) e o navegador nunca vê ela. Não cole a chave em chat nenhum.</p>
    </div>
  );
}
