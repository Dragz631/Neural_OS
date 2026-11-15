import { toLocalDate } from '../domain/dates';
import { topicosProvados } from '../domain/prova';
import { acharTopico, estadoDaTrilha, normalizar } from '../domain/roadmap';
import { isDue } from '../domain/srs';
import type { Id, Topic } from '../domain/types';
import type { TopicContext } from '../services/ai/professor';
import { useRoadmaps } from '../store/roadmaps';
import { useStudy } from '../store/study';

// O que estudar AGORA, sem o aluno escolher (Hugo, 14/11/2026: "perco muito tempo escolhendo").
// 1) revisão vencida (lembrar antes que esqueça); 2) o próximo item liberado e ainda não provado
// da trilha da matéria do Target; 3) o próprio Target.

export interface Escolha {
  topicId: Id;
  motivo: 'revisao' | 'trilha' | 'target';
  /** Uma frase pro card: por que é isso hoje. */
  porque: string;
}

export function oQueEstudarAgora(): Escolha | undefined {
  const st = useStudy.getState();
  const hoje = toLocalDate();
  const vencida = st.topics
    .filter((t) => t.lastStudiedAt && t.lesson && isDue(t.review, hoje))
    .sort((a, b) => a.review.due.localeCompare(b.review.due))[0];
  if (vencida) return { topicId: vencida.id, motivo: 'revisao', porque: 'Tem revisão vencida: lembrar agora segura o que você já aprendeu.' };

  const alvo = st.topics.find((t) => t.id === st.target.topicId);
  const subjectId = alvo?.subjectId;
  const roadmap = subjectId ? useRoadmaps.getState().porMateria[subjectId] : undefined;
  if (subjectId && roadmap) {
    const daMateria = st.topics.filter((t) => t.subjectId === subjectId);
    const provados = topicosProvados(st.sessions);
    const provado = (titulo: string) => {
      const t = acharTopico(daMateria, titulo);
      return !!t && provados.has(t.id);
    };
    const estados = estadoDaTrilha(roadmap, provado);
    for (let i = 0; i < roadmap.etapas.length; i++) {
      if (!estados[i]?.liberada) break;
      const item = roadmap.etapas[i].itens.find((it) => it.tipo !== 'opcional' && !estados[i].provados.has(normalizar(it.titulo)));
      if (!item) continue;
      const id = acharTopico(daMateria, item.titulo)?.id ?? st.addTopic({ subjectId, title: item.titulo });
      return { topicId: id, motivo: 'trilha', porque: `É o próximo passo da sua trilha: etapa ${i + 1}, "${roadmap.etapas[i].titulo}".` };
    }
  }
  if (alvo) return { topicId: alvo.id, motivo: 'target', porque: 'É o seu foco atual (Target).' };
  return undefined;
}

/** O contexto do tópico pro professor (o mesmo que a tela do Professor monta). */
export function contextoDoTopico(topicId: Id): TopicContext | undefined {
  const { topics, subjects, sessions } = useStudy.getState();
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) return undefined;
  const parents: Topic[] = [];
  let p = topics.find((t) => t.id === topic.parentId);
  while (p && parents.length < 5) {
    parents.push(p);
    p = topics.find((t) => t.id === p!.parentId);
  }
  return { topic, subject: subjects.find((s) => s.id === topic.subjectId), parents, sessions: sessions.filter((s) => s.topicId === topic.id) };
}
