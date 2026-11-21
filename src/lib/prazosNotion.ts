import { toLocalDate } from '../domain/dates';
import { XP_POR_TIPO, type TipoEntrega } from '../domain/entregas';
import { pendente } from '../domain/faculdade';
import { materiaPeloTexto, tipoPeloTitulo } from '../domain/prontidao';
import { useEntregas } from '../store/entregas';
import { useStudy } from '../store/study';

// Puxa provas, trabalhos e exercícios do Notion (abas da página da faculdade) pro painel.
// Só cria o que ainda não existe (pelo id do Notion); nunca apaga nem muda o que ele marcou no app.

interface LinhaNotion {
  notionId: string;
  titulo: string;
  data?: string;
  status?: string;
  tags: string[];
}

const CHAVE = 'neural-os-aparelho.prazosNotion';
/** Sozinho, no máximo a cada 6 h (a leitura do Notion é lenta e tem limite). */
const INTERVALO_MS = 6 * 60 * 60 * 1000;

export interface ResultadoPuxar {
  novos: number;
  erro?: string;
}

export async function puxarPrazosDoNotion(): Promise<ResultadoPuxar> {
  try {
    const r = await fetch('/api/faculdade');
    const f = await r.json();
    if (!r.ok) return { novos: 0, erro: f.erro ?? 'O Notion não respondeu.' };
    const hoje = toLocalDate();
    const { lista, criar } = useEntregas.getState();
    const subjects = useStudy.getState().subjects;
    const ids = new Set(lista.map((e) => e.notionId).filter(Boolean));
    let novos = 0;
    const abas: [LinhaNotion[] | undefined, TipoEntrega][] = [[f.provas, 'prova'], [f.trabalhos, 'trabalho'], [f.exercicios, 'exercicio']];
    for (const [linhas, tipoAba] of abas) {
      for (const l of linhas ?? []) {
        if (ids.has(l.notionId) || !pendente(l, hoje)) continue;
        const tipo = tipoPeloTitulo(l.titulo, tipoAba);
        criar({
          titulo: l.titulo,
          tipo,
          categoria: 'estudos',
          prazo: l.data,
          subjectId: materiaPeloTexto([l.titulo, ...l.tags].join(' '), subjects),
          tags: ['notion'],
          xp: XP_POR_TIPO[tipo],
          notionId: l.notionId,
        });
        ids.add(l.notionId);
        novos++;
      }
    }
    try {
      localStorage.setItem(CHAVE, String(Date.now()));
    } catch {
      /* sem localStorage: só puxa de novo na próxima vez */
    }
    return { novos };
  } catch (e) {
    return { novos: 0, erro: e instanceof Error ? e.message : 'Não deu pra ler o Notion.' };
  }
}

/** true se já passou o intervalo desde a última vez neste aparelho. */
export function hojeTemQuePuxar(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(CHAVE) ?? 0) > INTERVALO_MS;
  } catch {
    return false;
  }
}
