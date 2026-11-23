import { addDays, toLocalDate } from '../domain/dates';
import { montarSemana, pesoDaMateria, type MateriaDaSemana, type PlanoDomingo } from '../domain/domingo';
import { topicosProvados } from '../domain/prova';
import { acharTopico } from '../domain/roadmap';
import type { Id, Subject } from '../domain/types';
import { useDomingo } from '../store/domingo';
import { useEntregas } from '../store/entregas';
import { useRoadmaps } from '../store/roadmaps';
import { newId, useStudy } from '../store/study';

// Junta o que o domingo guiado precisa (matérias, peso, fila de cada uma) e grava a semana.

export interface MateriaOpcao {
  subject: Subject;
  peso: number;
  porque: string;
  /** Quantos tópicos ainda faltam provar nela. */
  faltam: number;
  temTrilha: boolean;
}

/** A fila de uma matéria: itens essenciais da trilha ainda não provados, na ordem; sem trilha, os tópicos dela. */
function filaDaMateria(subjectId: Id, criar: boolean, max = 10): { topicId: Id; titulo: string }[] {
  const st = useStudy.getState();
  const provados = topicosProvados(st.sessions);
  const daMateria = st.topics.filter((t) => t.subjectId === subjectId);
  const roadmap = useRoadmaps.getState().porMateria[subjectId];
  const fila: { topicId: Id; titulo: string }[] = [];
  if (roadmap) {
    for (const etapa of roadmap.etapas)
      for (const it of etapa.itens) {
        if (fila.length >= max) return fila;
        if (it.tipo === 'opcional') continue;
        const t = acharTopico(daMateria, it.titulo);
        if (t && provados.has(t.id)) continue;
        // Só cria o tópico quando a semana for gravada (na prévia, um id provisório).
        fila.push({ topicId: t?.id ?? (criar ? st.addTopic({ subjectId, title: it.titulo }) : `novo:${it.titulo}`), titulo: it.titulo });
      }
    if (fila.length) return fila;
  }
  return daMateria
    .filter((t) => !provados.has(t.id))
    .slice(0, max)
    .map((t) => ({ topicId: t.id, titulo: t.title }));
}

export function opcoesDeMaterias(): MateriaOpcao[] {
  const st = useStudy.getState();
  const hoje = toLocalDate();
  const entregas = useEntregas.getState().lista;
  const alvo = st.topics.find((t) => t.id === st.target.topicId);
  const roadmaps = useRoadmaps.getState().porMateria;
  return st.subjects
    .map((subject) => {
      const { peso, porque } = pesoDaMateria(subject.id, entregas, hoje, alvo?.subjectId === subject.id);
      return { subject, peso, porque, faltam: filaDaMateria(subject.id, false, 99).length, temTrilha: !!roadmaps[subject.id] };
    })
    .filter((m) => m.faltam > 0)
    .sort((a, b) => b.peso - a.peso || a.subject.name.localeCompare(b.subject.name));
}

/** Prévia ou gravação: devolve os 7 dias. `gravar` cria os tópicos novos, salva a semana e as respostas. */
export function semanaGuiada(p: PlanoDomingo, gravar: boolean) {
  const datas = Array.from({ length: 7 }, (_, i) => addDays(p.weekStart, i));
  const materias: MateriaDaSemana[] = p.materias.map((m) => ({ ...m, fila: filaDaMateria(m.subjectId, gravar) }));
  const dias = montarSemana({ datas, hoje: toLocalDate(), materias, tempos: p.tempos, topics: useStudy.getState().topics, makeId: () => newId('pl') });
  if (gravar) {
    useStudy.getState().setWeekPlan({ weekStart: p.weekStart, days: dias });
    useDomingo.getState().salvar(p);
  }
  return { datas, dias };
}
