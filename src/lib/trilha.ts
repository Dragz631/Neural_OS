import { acharTopico, type ConversaTrilha } from '../domain/roadmap';
import { gerarRoadmap, revisarRoadmap } from '../services/ai/roadmap';
import { slidesDaMateria } from './notebookVivo';
import { useRoadmaps } from '../store/roadmaps';
import { useStudy } from '../store/study';
import { rodarTarefa } from '../store/tarefas';

// "Diga o que quer aprender e o professor sabe o que fazer" (Hugo, 10/11/2026).
// 12/11/2026: montar sem perguntar deu uma trilha genérica e ruim de Geografia (UTM, ArcGIS,
// itens em inglês). Agora o professor PERGUNTA antes (pra quê, o que já sabe, o que te
// interessa: o Target mostra as 3 perguntas quando a matéria não tem trilha) e monta em
// cima disso. "Refazer" aceita pedido ("mais básico", "foca em mapas").

/** Monta (ou refaz) o roadmap da matéria e cria os tópicos da 1ª etapa. Roda como tarefa. */
export function montarTrilha(subjectId: string, opcoes: { conversa?: ConversaTrilha; refazer?: string } = {}) {
  const subject = useStudy.getState().subjects.find((s) => s.id === subjectId);
  if (!subject) return;
  const atual = useRoadmaps.getState().porMateria[subjectId];
  const conversa = opcoes.conversa ?? atual?.conversa;
  void rodarTarefa(`roadmap:${subjectId}`, { rotulo: `Professor ${opcoes.refazer ? 'refazendo' : 'montando'} a trilha de ${subject.name}`, aba: 'professor', avisarPronto: `Trilha de ${subject.name} pronta` }, async (signal) => {
    const topicos = () => useStudy.getState().topics.filter((t) => t.subjectId === subjectId);
    const rascunho = await gerarRoadmap(
      {
        materia: subject.name,
        objetivo: conversa?.objetivo,
        conversa,
        topicosAtuais: topicos().map((t) => t.title),
        slides: slidesDaMateria(subjectId),
        ...(opcoes.refazer && atual ? { refazer: { pedido: opcoes.refazer, atual } } : {}),
      },
      signal,
    );
    // Na risca: o professor revisor confere (buraco, ordem, fora do objetivo) antes de salvar.
    const roadmap = await revisarRoadmap(rascunho, conversa, signal);
    useRoadmaps.getState().salvar(subjectId, { ...roadmap, ...(conversa ? { conversa } : {}) });
    // A 1ª etapa vira tópicos de verdade: já dá pra pedir a aula do primeiro.
    let primeiro: string | undefined;
    for (const item of roadmap.etapas[0]?.itens ?? []) {
      const id = acharTopico(topicos(), item.titulo)?.id ?? useStudy.getState().addTopic({ subjectId, title: item.titulo });
      primeiro ??= id;
    }
    // O Target nesta matéria sem aula nenhuma ainda? Aponta pro começo da trilha.
    const st = useStudy.getState();
    const alvo = st.topics.find((t) => t.id === st.target.topicId);
    if (primeiro && alvo?.subjectId === subjectId && topicos().every((t) => !t.lesson)) st.setTarget({ ...st.target, topicId: primeiro });
  });
}
