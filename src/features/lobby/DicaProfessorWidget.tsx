import { useMemo } from 'react';
import { create } from 'zustand';
import { Check, GraduationCap } from 'lucide-react';
import { toLocalDate } from '../../domain/dates';
import { dicaDoDia } from '../../domain/dicaDoProfessor';
import { persist } from '../../lib/persistir';
import { useNav } from '../../store/nav';
import { useRascunhos } from '../../store/rascunhos';
import { useStudy } from '../../store/study';
import { Button, Panel } from '../../components/ui';

// Widget "Dica do professor": uma por dia, em cima do que faltou nas provas.
// "Já consigo" tira a lacuna da fila (só no dia seguinte vem outra: uma por dia).

interface DicasState {
  resolvidas: string[];
  /** Dia em que ele marcou "já consigo" (o widget mostra o parabéns até amanhã). */
  feitaEm?: string;
  resolver: (chave: string) => void;
}

const useDicas = create<DicasState>()(
  persist(
    (set) => ({
      resolvidas: [],
      resolver: (chave) =>
        set((s) => ({
          resolvidas: [...s.resolvidas.filter((x) => x !== chave), chave].slice(-200),
          feitaEm: toLocalDate(),
        })),
    }),
    { name: 'neural-os.dicas', version: 1 },
  ),
);

export function DicaProfessorWidget() {
  const sessions = useStudy((s) => s.sessions);
  const topics = useStudy((s) => s.topics);
  const subjects = useStudy((s) => s.subjects);
  const resolvidas = useDicas((s) => s.resolvidas);
  const feitaEm = useDicas((s) => s.feitaEm);
  const go = useNav((s) => s.go);
  const hoje = toLocalDate();
  const feitaHoje = feitaEm === hoje;
  // Com a de hoje resolvida, calcula sem ela só amanhã: aqui a lista "congela" no começo do dia.
  const dica = useMemo(
    () =>
      dicaDoDia({
        hoje,
        sessions,
        topics,
        subjects,
        resolvidas: feitaHoje ? resolvidas.slice(0, -1) : resolvidas,
      }),
    [hoje, sessions, topics, subjects, resolvidas, feitaHoje],
  );

  const tentar = () => {
    if (!dica.topicId) return;
    useRascunhos.getState().pedirAoChat({
      topicId: dica.topicId,
      // Não é tentativa de exercício: não entra na escada de ajuda (que pode liberar a resposta).
      tipo: 'lacuna',
      pedido: `Dica do dia: na prova de "${dica.topico}" faltou isto: "${dica.texto}". Quero fechar esse buraco sozinho. Me faz UMA pergunta pra eu pensar, sem me dar a resposta.`,
    });
    go('professor', dica.topicId);
  };

  return (
    <Panel title="Dica do professor">
      <div className="flex gap-2.5">
        <GraduationCap size={18} className="mt-0.5 shrink-0 text-accent" />
        {/* Largo: o que faltou à esquerda, o desafio à direita (container query: depende do tamanho do widget). */}
        <div className="@container min-w-0 flex-1 text-xs">
          <div className="grid gap-2 @lg:grid-cols-2 @lg:gap-4">
            <div className="space-y-1">
              {dica.tipo === 'lacuna' ? (
                <p className="text-muted">
                  Na sua prova de <b className="text-fg">{dica.topico}</b>
                  {dica.materia && <span> ({dica.materia})</span>} faltou:
                </p>
              ) : (
                <p className="text-muted">Pra aprender sem depender de ninguém:</p>
              )}
              <p className="text-sm font-bold leading-snug text-fg">{dica.texto}</p>
            </div>
            <div className="space-y-2">
              <p className="rounded border border-line bg-bg px-2 py-1.5 leading-relaxed text-fg">
                <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-accent">Desafio</span>
                {dica.desafio}
              </p>
              {feitaHoje ? (
                <p className="flex items-center gap-1 text-accent">
                  <Check size={12} /> Boa! Amanhã tem outra.
                </p>
              ) : (
                dica.tipo === 'lacuna' && (
                  <div className="flex flex-wrap gap-1.5">
                    <Button variant="primary" className="px-2 py-1 text-[10px]" onClick={tentar}>
                      Tentar com o professor
                    </Button>
                    <Button className="px-2 py-1 text-[10px]" onClick={() => useDicas.getState().resolver(dica.chave)} title="Tira essa lacuna da fila">
                      Já consigo
                    </Button>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
