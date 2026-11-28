import { useEffect, useMemo, useState } from 'react';
import type { Lesson, Topic } from '../../domain/types';
import { useRascunhos } from '../../store/rascunhos';
import { useBoards } from '../lousa/boardsStore';
import { chaveDaAula, useAulaNaTela } from '../../store/aulaNaTela';
import { Board, type DesenhoNovo, type EstadoQuadro } from '../lousa/LousaPage';
import { aulaParaElementos, cenaParaElementos } from './aulaParaQuadro';

/**
 * Quadro do Prof. A.Ilson = o mesmo Excalidraw da Lousa, um por tópico.
 * Ele desenha a aula; você anota em volta, cola vídeo do YouTube (Incorporar),
 * usa a biblioteca. Aula nova é desenhada ao lado, sem apagar nada; o desenho
 * que o chat sugeriu ("Pôr no quadro") também. O quadro é do professor: fica só
 * aqui, não na lista da Lousa.
 */
export function QuadroProfessor({ topic, lesson }: { topic: Topic; lesson?: Lesson }) {
  const quadro = useBoards((s) => s.boards.find((b) => b.quadroDe === topic.id));
  const doChat = useRascunhos((s) => s.paraQuadro[topic.id]);

  useEffect(() => {
    if (!quadro) useBoards.getState().quadroDoTopico(topic.id, topic.title);
  }, [quadro, topic.id, topic.title]);

  const aulaDesenhada = !!lesson && !!quadro?.desenhados?.includes(chaveDaAula(lesson.generatedAt));

  // O mais recente entre a aula e o desenho do chat é o que entra (cada um uma vez só).
  const desenho = useMemo<DesenhoNovo | undefined>(() => {
    const daAula: DesenhoNovo | undefined = lesson ? { chave: chaveDaAula(lesson.generatedAt), criar: () => aulaParaElementos(topic.title, lesson) } : undefined;
    // A aula vem antes do desenho do chat enquanto ainda não entrou no quadro.
    if (!doChat || (daAula && !aulaDesenhada)) return daAula;
    const quandoChat = Number(doChat.chave.split(':')[1]) || 0;
    if (daAula && lesson && new Date(lesson.generatedAt).getTime() > quandoChat) return daAula;
    const { msgEm } = doChat;
    return {
      chave: doChat.chave,
      criar: () => cenaParaElementos(doChat.titulo, doChat.cena),
      substituir: doChat.substituir,
      aoCriar: msgEm ? (ids) => useRascunhos.getState().marcarNoQuadro(topic.id, msgEm, ids) : undefined,
    };
  }, [lesson, topic.title, topic.id, doChat, aulaDesenhada]);

  // O quadro não abriu ou o desenho não está aqui: a explicação aparece em texto, nunca some.
  const [estado, setEstado] = useState<EstadoQuadro>('ok');
  const emTexto = estado !== 'ok' && !!lesson;
  useEffect(() => {
    if (emTexto) useAulaNaTela.getState().mostrar(topic.id, chaveDaAula(lesson.generatedAt));
  }, [emTexto, lesson, topic.id]);

  if (!quadro) return null;
  return (
    <>
    {emTexto && (
      <div className="mb-2 max-h-[50vh] space-y-2 overflow-y-auto rounded border border-warn/60 bg-panel p-3 text-sm leading-relaxed">
        <p className="text-xs font-bold uppercase tracking-widest text-warn">A explicação, em texto</p>
        <p className="whitespace-pre-wrap">{lesson.explanation}</p>
        {lesson.keyPoints.length > 0 && (
          <ul className="list-disc pl-5">
            {lesson.keyPoints.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        )}
      </div>
    )}
    <div className="h-[72vh] min-h-[480px] overflow-hidden rounded border border-line">
      <Board key={quadro.id} boardId={quadro.id} name={quadro.name} topicId={topic.id} desenho={desenho} aoEstado={setEstado} />
    </div>
    </>
  );
}
