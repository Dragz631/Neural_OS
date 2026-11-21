import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import { formatShort, toLocalDate } from '../../domain/dates';
import { horas, prontidao, quantoFalta } from '../../domain/prontidao';
import { topicosProvados } from '../../domain/prova';
import { BarraPronto } from './PainelProvas';
import { explicaPronto } from './painelProvasDados';
import { CATEGORIA, STATUS } from '../../domain/entregas';
import { useEntregas } from '../../store/entregas';
import { useStudy } from '../../store/study';
import { Empty, Modal } from '../../components/ui';
import { NovaEntregaForm } from './NovaEntregaForm';

/** College Tracker: trabalhos, provas e listas, com ciclo de status. */
export function CollegeTracker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lista = useEntregas((s) => s.lista);
  const ciclar = useEntregas((s) => s.ciclarStatus);
  const apagar = useEntregas((s) => s.apagar);
  const subjects = useStudy((s) => s.subjects);
  const topics = useStudy((s) => s.topics);
  const sessions = useStudy((s) => s.sessions);
  const somarFora = useEntregas((s) => s.somarFora);
  const provados = useMemo(() => topicosProvados(sessions), [sessions]);
  const hoje = toLocalDate();

  return (
    <Modal open={open} onClose={onClose} title="College Tracker // trabalhos & entregas" wide>
      <NovaEntregaForm />
      <div className="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
        {lista.length === 0 && <Empty>Nada cadastrado ainda.</Empty>}
        {lista.map((e) => (
          <div key={e.id} className="flex items-start gap-3 rounded border border-line bg-bg p-2.5">
            <button
              type="button"
              onClick={() => ciclar(e.id)}
              className="mt-0.5 shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold"
              style={{ borderColor: STATUS[e.status].cor, color: STATUS[e.status].cor }}
              title="Avançar status (entregar dá XP)"
            >
              {STATUS[e.status].rotulo}
            </button>
            <div className="min-w-0 flex-1">
              <p className={e.status === 'entregue' ? 'text-sm text-muted line-through' : 'text-sm'}>{e.titulo}</p>
              <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                <span style={{ color: CATEGORIA[e.categoria].cor }}>{CATEGORIA[e.categoria].rotulo}</span>
                <span className="text-muted">· {e.tipo}</span>
                {e.prazo && <span className="text-warn">· prazo {formatShort(e.prazo)}</span>}
                {e.prazo && e.status !== 'entregue' && <span className="text-muted">({quantoFalta(prontidao(e, { topics, sessions, provados, hoje }).diasFaltam)})</span>}
                {e.subjectId && <span className="text-info">· {subjects.find((s) => s.id === e.subjectId)?.name}</span>}
                {e.tags.map((t) => (
                  <span key={t} className="text-muted">
                    #{t}
                  </span>
                ))}
              </div>
              {e.status !== 'entregue' && <Pronto e={e} p={prontidao(e, { topics, sessions, provados, hoje })} somarFora={somarFora} />}
            </div>
            <button type="button" onClick={() => confirm(`Apagar "${e.titulo}"?`) && apagar(e.id)} className="text-muted hover:text-danger" aria-label="Apagar">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

/** Barra "pronto" e o "estudei fora" (pra barra não mentir quando ele estuda pelo livro ou em grupo). */
function Pronto({ e, p, somarFora }: { e: { id: string }; p: ReturnType<typeof prontidao>; somarFora: (id: string, m: number) => void }) {
  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <BarraPronto p={p} />
        </div>
        <span className="text-[10px] text-muted">pronto {p.pct}%</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
        <span>{explicaPronto(p)}{p.minutosFora > 0 && ` · ${horas(p.minutosFora)} fora do app`}</span>
        <span className="ml-auto">estudei fora:</span>
        {[30, 60].map((m) => (
          <button key={m} type="button" onClick={() => somarFora(e.id, m)} className="rounded border border-line px-1.5 py-0.5 hover:border-accent hover:text-accent">
            +{m === 60 ? '1h' : '30 min'}
          </button>
        ))}
        {p.minutosFora > 0 && (
          <button type="button" onClick={() => somarFora(e.id, -30)} className="rounded border border-line px-1.5 py-0.5 hover:text-fg" title="Corrigir: tirar 30 min">
            −30
          </button>
        )}
      </div>
    </div>
  );
}
