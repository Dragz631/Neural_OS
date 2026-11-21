import { useMemo } from 'react';
import { toLocalDate } from '../../domain/dates';
import { ordenarPorPrazo, type Entrega, type TipoEntrega } from '../../domain/entregas';
import { horas, prontidao, type Prontidao } from '../../domain/prontidao';
import { topicosProvados } from '../../domain/prova';
import { useEntregas } from '../../store/entregas';
import { useStudy } from '../../store/study';

// Dados do painel de provas (separado dos componentes por causa do recarregamento rápido do Vite).

export const TIPO_ROTULO: Record<TipoEntrega, string> = { prova: 'PROVA', teste: 'TESTE', trabalho: 'TRABALHO', exercicio: 'EXERCÍCIOS', outro: 'OUTRO' };

export interface LinhaPainel {
  e: Entrega;
  p: Prontidao;
  materia?: string;
}

/** As entregas abertas com a conta de cada uma (a mais urgente primeiro). */
export function useLinhasPainel(): LinhaPainel[] {
  const lista = useEntregas((s) => s.lista);
  const topics = useStudy((s) => s.topics);
  const sessions = useStudy((s) => s.sessions);
  const subjects = useStudy((s) => s.subjects);
  return useMemo(() => {
    const hoje = toLocalDate();
    const provados = topicosProvados(sessions);
    return ordenarPorPrazo(lista).map((e) => ({
      e,
      p: prontidao(e, { topics, sessions, provados, hoje }),
      materia: subjects.find((s) => s.id === e.subjectId)?.name,
    }));
  }, [lista, topics, sessions, subjects]);
}

export const urgente = (d?: number) => d !== undefined && d <= 3;

/** De onde veio o número da barra, em palavras. */
export function explicaPronto(p: Prontidao): string {
  return p.base === 'topicos' ? `${p.provados} de ${p.totalTopicos} tópicos provados` : `${horas(p.minutos)} estudadas`;
}

