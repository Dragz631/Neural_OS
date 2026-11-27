import { topicosProvados } from '../domain/prova';
import { blocoVespera, type Resgate } from '../domain/resgate';
import { acharTopico } from '../domain/roadmap';
import type { Entrega } from '../domain/entregas';
import { gerarCena } from '../services/ai/cena';
import { generateLesson } from '../services/ai/professor';
import { folhaDeRevisao, montarResgate } from '../services/ai/resgate';
import { useConexoes } from '../store/conexoes';
import { useImportacao } from '../store/importacao';
import { useNav } from '../store/nav';
import { useResgate } from '../store/resgate';
import { useRoadmaps } from '../store/roadmaps';
import { useStudy } from '../store/study';
import { rodarTarefa } from '../store/tarefas';
import { contextoDoTopico } from './oQueEstudar';

// As ações do Modo Resgate: montar o plano, abrir um bloco (com a aula de véspera) e a folha final.

export const chaveMontar = (entregaId: string) => `resgate:${entregaId}`;
export const chaveFolha = (entregaId: string) => `resgate-folha:${entregaId}`;

/** Triagem do professor (tarefa em segundo plano): o plano fica salvo e os tópicos dos blocos já existem. */
export function iniciarResgate(e: Entrega, minutos: number) {
  const subjectId = e.subjectId;
  if (!subjectId) return;
  const st = useStudy.getState();
  const materia = st.subjects.find((s) => s.id === subjectId)?.name ?? 'a matéria';
  void rodarTarefa(chaveMontar(e.id), { rotulo: `Professor montando o resgate de ${materia}`, aba: 'lobby', avisarPronto: `Plano de resgate de ${materia} pronto` }, async (signal) => {
    const fontes = Object.values(useImportacao.getState().porFonte[subjectId] ?? {});
    const topicos = useStudy.getState().topics.filter((t) => t.subjectId === subjectId);
    const trilha = useRoadmaps.getState().porMateria[subjectId]?.etapas.flatMap((et) => et.itens.map((i) => i.titulo)) ?? [];
    const provados = topicosProvados(useStudy.getState().sessions);
    const plano = await montarResgate(
      {
        materia,
        prova: e.titulo,
        minutos,
        fontes,
        topicos: [...new Set([...trilha, ...topicos.map((t) => t.title)])].slice(0, 80),
        provados: topicos.filter((t) => provados.has(t.id)).map((t) => t.title),
      },
      signal,
    );
    // Cada bloco num tópico do app: o que já existe (mesmo nome) ou um novo.
    const blocos = plano.blocos.map((b) => {
      const atual = useStudy.getState().topics.filter((t) => t.subjectId === subjectId);
      const t = acharTopico(atual, b.titulo);
      return { ...b, topicId: t?.id ?? useStudy.getState().addTopic({ subjectId, title: b.titulo }) };
    });
    const agora = new Date();
    useResgate.getState().salvar({
      entregaId: e.id,
      subjectId,
      minutos,
      plano: { ...plano, blocos },
      feitos: [],
      criadoEm: agora.toISOString(),
      pararEm: new Date(agora.getTime() + minutos * 60_000).toISOString(),
    });
  });
}

/** Abre o bloco: a aula de véspera é preparada (uma vez por plano) e o Professor abre no tópico. */
export function comecarBloco(r: Resgate, i: number) {
  const b = r.plano.blocos[i];
  if (!b?.topicId) return;
  const topicId = b.topicId;
  const ctx = contextoDoTopico(topicId);
  // Aula feita antes do plano não é de véspera: refaz no modo resgate (a antiga fica no histórico do tópico).
  const jaTemDeVespera = ctx?.topic.lesson && new Date(ctx.topic.lesson.generatedAt).getTime() >= new Date(r.criadoEm).getTime();
  if (ctx && !jaTemDeVespera) {
    void rodarTarefa(`aula:${topicId}`, { rotulo: `Professor preparando o bloco ${i + 1}: ${b.titulo}`, aba: 'professor', topicId, avisarPronto: `Bloco ${i + 1} pronto: ${b.titulo}` }, async (signal) => {
      // A aula do resgate é a que mais importa: vai pro motor difícil (no leve, a receita e a analogia sumiam).
      const motor = useConexoes.getState().motores.dificil ? 'dificil' : undefined;
      const l = await generateLesson(ctx, signal, undefined, undefined, blocoVespera(r, i), motor);
      useStudy.getState().setLesson(topicId, l);
      try {
        const cena = await gerarCena(ctx, l, signal);
        const agora = useStudy.getState().topics.find((t) => t.id === topicId)?.lesson;
        if (agora) useStudy.getState().setLesson(topicId, { ...agora, cena, generatedAt: agora.generatedAt });
      } catch (err) {
        if (signal.aborted) throw err; // o desenho falhar não derruba a aula
      }
    });
  }
  useNav.getState().go('professor', topicId);
}

/** A folha de revisão de 1 página (pra ler de manhã ou consultar, se puder). */
export function gerarFolha(r: Resgate) {
  const materia = useStudy.getState().subjects.find((s) => s.id === r.subjectId)?.name ?? 'a matéria';
  void rodarTarefa(chaveFolha(r.entregaId), { rotulo: `Professor escrevendo a folha de revisão de ${materia}`, aba: 'lobby', avisarPronto: 'Folha de revisão pronta' }, async (signal) => {
    const folha = await folhaDeRevisao(materia, r.plano, signal);
    useResgate.getState().guardarFolha(r.entregaId, folha);
  });
}
