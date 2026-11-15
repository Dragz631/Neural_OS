import { planoDaChegada, type Chegada } from '../domain/chegada';
import { toLocalDate } from '../domain/dates';
import type { Id } from '../domain/types';
import { gerarCena } from '../services/ai/cena';
import { generateLesson } from '../services/ai/professor';
import { chegadaDeHoje, useChegada } from '../store/chegada';
import { iaLigada, useConexoes } from '../store/conexoes';
import { useFoco } from '../store/foco';
import { useNav } from '../store/nav';
import { useStudy } from '../store/study';
import { rodarTarefa } from '../store/tarefas';
import { contextoDoTopico, oQueEstudarAgora } from './oQueEstudar';

// As ações do "Cheguei" e do "Voltei" (Hugo, 14/11/2026). Cheguei: monta o plano do dia,
// escolhe o que estudar e já prepara a aula ENQUANTO ele toma uma água. Começar: abre a aula
// com o estudo guiado rodando. Voltei: retoma de onde parou, sem procurar nada.

const agoraHHMM = () => new Date().toTimeString().slice(0, 5);

/** Prepara a aula do tópico (texto e depois o desenho), se ainda não tem. Roda como tarefa. */
export function prepararAula(topicId: Id, comoChegou: string) {
  const ctx = contextoDoTopico(topicId);
  if (!ctx || ctx.topic.lesson || !iaLigada(useConexoes.getState().motores)) return;
  void rodarTarefa(`aula:${topicId}`, { rotulo: `Professor preparando a aula de ${ctx.topic.title}`, aba: 'professor', topicId, avisarPronto: `Aula de ${ctx.topic.title} pronta` }, async (signal) => {
    const l = await generateLesson(ctx, signal, undefined, undefined, comoChegou);
    useStudy.getState().setLesson(topicId, l);
    try {
      const cena = await gerarCena(ctx, l, signal);
      const agora = useStudy.getState().topics.find((t) => t.id === topicId)?.lesson;
      if (agora) useStudy.getState().setLesson(topicId, { ...agora, cena, generatedAt: new Date().toISOString() });
    } catch (e) {
      if (signal.aborted) throw e; // o desenho falhar não derruba a aula
    }
  });
}

/** "Cheguei": guarda o check-in, monta o plano, escolhe o tópico e já prepara a aula. */
export function chegar(c: Chegada) {
  const plano = planoDaChegada(c);
  const data = toLocalDate();
  const st = useStudy.getState();
  st.setCheckin({ ...(st.checkins[data] ?? {}), date: data, energy: c.energia, minutesAvailable: c.minutos, chegadaEm: agoraHHMM() });
  const escolha = oQueEstudarAgora();
  useChegada.getState().salvarHoje({ data, chegada: c, plano, topicId: escolha?.topicId, motivo: escolha?.motivo, porque: escolha?.porque, em: new Date().toISOString() });
  if (escolha && escolha.motivo !== 'revisao') prepararAula(escolha.topicId, plano.paraAula);
}

/** "Começar": abre a aula de hoje com o estudo guiado no ritmo do plano. */
export function comecarHoje() {
  const h = chegadaDeHoje();
  if (!h) return;
  if (!useFoco.getState().sessao) useFoco.getState().comecar(h.topicId, h.plano.ritmo, h.plano.blocos);
  useChegada.getState().marcarOndeParou(undefined);
  useNav.getState().go('professor', h.topicId);
}

/** "Voltei": retoma o tópico e o estudo guiado de onde parou; a frase de onde estava vai pro diário. */
export function voltar(lembrou?: string) {
  const o = useChegada.getState().ondeParou;
  if (!o) return;
  if (lembrou?.trim() && o.topicId) useStudy.getState().addDiario(o.topicId, { tipo: 'conceito', original: `[voltando de uma interrupção] ${lembrou.trim().slice(0, 400)}` });
  if (!useFoco.getState().sessao) useFoco.getState().comecar(o.topicId, o.ritmo, Math.max(1, o.blocos));
  else if (useFoco.getState().sessao?.pausadaEm) useFoco.getState().retomar();
  useChegada.getState().marcarOndeParou(undefined);
  useNav.getState().go('professor', o.topicId);
}
