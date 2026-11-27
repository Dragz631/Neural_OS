import { toLocalDate } from '../domain/dates';
import { topicosProvados } from '../domain/prova';
import { acharTopico, estadoDaTrilha, normalizar } from '../domain/roadmap';
import { isDue } from '../domain/srs';
import { proximoTopico } from '../domain/materias';
import type { Id, Topic } from '../domain/types';
import type { TopicContext } from '../services/ai/professor';
import { useRoadmaps } from '../store/roadmaps';
import { useStudy } from '../store/study';
import { resgateAtivo } from '../store/resgate';
import { proximoBloco } from '../domain/resgate';

// O que estudar AGORA, sem o aluno escolher (Hugo, 14/11/2026: "perco muito tempo escolhendo").
// 1) revisão vencida (lembrar antes que esqueça); 2) o próximo item liberado e ainda não provado
// da trilha da matéria do Target; 3) o próprio Target.

export interface Escolha {
  topicId: Id;
  motivo: 'revisao' | 'trilha' | 'target' | 'resgate';
  /** Uma frase pro card: por que é isso hoje. */
  porque: string;
}

export function oQueEstudarAgora(): Escolha | undefined {
  const st = useStudy.getState();
  const hoje = toLocalDate();
  // Véspera de prova: o próximo bloco do resgate passa na frente de tudo.
  const r = resgateAtivo();
  const i = r ? proximoBloco(r) : undefined;
  const bloco = r && i !== undefined ? r.plano.blocos[i] : undefined;
  if (r && bloco?.topicId && st.topics.some((t) => t.id === bloco.topicId)) {
    return { topicId: bloco.topicId, motivo: 'resgate', porque: `Prova amanhã: bloco ${i! + 1} de ${r.plano.blocos.length} do resgate. Objetivo: ${bloco.saberFazer}` };
  }
  const vencida = st.topics
    .filter((t) => t.lastStudiedAt && t.lesson && isDue(t.review, hoje))
    .sort((a, b) => a.review.due.localeCompare(b.review.due))[0];
  if (vencida) return { topicId: vencida.id, motivo: 'revisao', porque: 'Tem revisão vencida: lembrar agora segura o que você já aprendeu.' };

  const alvo = st.topics.find((t) => t.id === st.target.topicId);
  const daTrilha = alvo ? proximoDaTrilha(alvo.subjectId) : undefined;
  if (daTrilha) return { topicId: daTrilha.topicId, motivo: 'trilha', porque: `É o próximo passo da sua trilha: ${daTrilha.porque}` };
  if (alvo) return { topicId: alvo.id, motivo: 'target', porque: 'É o seu foco atual (Target).' };
  return undefined;
}

export interface ProximoDaMateria {
  topicId: Id;
  /** Uma frase: onde ele está na matéria e por que é esse. */
  porque: string;
}

/** O próximo item essencial LIBERADO e ainda não provado da trilha da matéria (cria o tópico se faltar). */
function proximoDaTrilha(subjectId: Id): ProximoDaMateria | undefined {
  const st = useStudy.getState();
  const roadmap = useRoadmaps.getState().porMateria[subjectId];
  if (!roadmap) return undefined;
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
    return { topicId: id, porque: `etapa ${i + 1} de ${roadmap.etapas.length}, "${roadmap.etapas[i].titulo}". É o próximo que você ainda não provou.` };
  }
  return undefined;
}

/**
 * Ele escolhe só a matéria; o Neural-OS sabe onde ele está (Hugo, 23/11/2026: a lista de todos os
 * tópicos fazia perder tempo escolhendo). Trilha primeiro; sem trilha, o primeiro não dominado.
 * Pode criar o tópico da trilha: chame num clique, não no render.
 */
export function proximoDaMateria(subjectId: Id): ProximoDaMateria | undefined {
  const daTrilha = proximoDaTrilha(subjectId);
  if (daTrilha) return { ...daTrilha, porque: daTrilha.porque.charAt(0).toUpperCase() + daTrilha.porque.slice(1) };
  const t = proximoTopico(useStudy.getState().topics.filter((x) => x.subjectId === subjectId));
  return t ? { topicId: t.id, porque: 'É o primeiro tópico dessa matéria que você ainda não domina.' } : undefined;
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
