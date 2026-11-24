import { useState } from 'react';
import { DoorOpen, Play, RotateCcw } from 'lucide-react';
import { ANTES, TEMPOS } from '../domain/chegada';
import type { Pratica, Preparo as TipoPreparo } from '../domain/neuro';
import type { Energy } from '../domain/types';
import { toLocalDate } from '../domain/dates';
import { ritmoPor } from '../domain/foco';
import { chegar, comecarHoje, voltar } from '../lib/chegar';
import { cn } from '../lib/utils';
import { useChegada } from '../store/chegada';
import { useFoco } from '../store/foco';
import { useStudy } from '../store/study';
import { useTarefa } from '../store/tarefas';
import { Orbe } from './Orbe';
import { Button, Input } from './ui';

// "Cheguei" (Hugo, 14/11/2026): UM botão quando chega. Ele conta como chegou, o professor
// monta o plano do dia, escolhe o que estudar e prepara a aula. Depois é só "Começar".
// "Voltei": a mãe chamou pra lavar a louça? Volta em 1 toque, do ponto onde parou.

const ENERGIAS: { v: Energy; rotulo: string }[] = [
  { v: 1, rotulo: 'Baixa, tô cansado' },
  { v: 2, rotulo: 'Normal' },
  { v: 3, rotulo: 'Alta, tô ligado' },
];

/** O card do topo do Lobby: Voltei (se parou no meio) > Hoje (se já chegou) > Cheguei. */
export function Cheguei() {
  const hoje = useChegada((s) => (s.hoje?.data === toLocalDate() ? s.hoje : undefined));
  const ondeParou = useChegada((s) => s.ondeParou);
  if (ondeParou) return <CardVoltei />;
  if (hoje) return <CardHoje />;
  return <CardChegar />;
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo} className={cn('rounded border px-2.5 py-1.5 text-xs', ativo ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-fg')}>
      {children}
    </button>
  );
}

function CardChegar() {
  const [aberto, setAberto] = useState(false);
  const [antes, setAntes] = useState<string[]>([]);
  const [energia, setEnergia] = useState<Energy>();
  const [minutos, setMinutos] = useState<number>();
  const alternar = (id: string) => setAntes((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  const pronto = !!energia && !!minutos;

  if (!aberto) {
    return (
      <section data-tour="cheguei" className="glow flex flex-wrap items-center gap-4 rounded border border-accent/70 bg-panel p-5">
        <DoorOpen size={28} className="text-accent" />
        <div className="min-w-0 flex-1">
          <p className="fonte-titulo text-[11px] uppercase tracking-[0.25em] text-accent">Chegou pra estudar?</p>
          <p className="text-sm text-muted">Aperta aqui, me conta como você chegou e eu deixo tudo pronto: o que estudar, o ritmo e a aula.</p>
        </div>
        <Button variant="primary" className="botao-ascii w-full px-5 py-2.5 text-sm sm:w-auto" onClick={() => setAberto(true)}>
          <DoorOpen size={16} /> Cheguei
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded border border-accent/70 bg-panel p-5">
      <div className="flex items-center gap-3">
        <Orbe estado="idle" tamanho={40} />
        <p className="text-sm text-fg">E aí! Antes de começar, me conta rapidinho como você chegou. Assim eu monto a aula do jeito certo pra hoje.</p>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs text-muted">1. O que você fez quando chegou? (pode marcar mais de um, sem julgamento)</p>
        <div className="flex flex-wrap gap-1.5">
          {ANTES.map((a) => (
            <Chip key={a.id} ativo={antes.includes(a.id)} onClick={() => alternar(a.id)}>
              {a.rotulo}
            </Chip>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs text-muted">2. Como tá a energia?</p>
        <div className="flex flex-wrap gap-1.5">
          {ENERGIAS.map((e) => (
            <Chip key={e.v} ativo={energia === e.v} onClick={() => setEnergia(e.v)}>
              {e.rotulo}
            </Chip>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs text-muted">3. Quanto tempo você tem?</p>
        <div className="flex flex-wrap gap-1.5">
          {TEMPOS.map((m) => (
            <Chip key={m} ativo={minutos === m} onClick={() => setMinutos(m)}>
              {m >= 90 ? '1h30 ou mais' : m >= 60 ? '1 hora' : `${m} min`}
            </Chip>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={!pronto} onClick={() => pronto && chegar({ antes, energia: energia!, minutos: minutos! })}>
          Pronto, monta pra mim
        </Button>
        <Button onClick={() => setAberto(false)}>Depois</Button>
      </div>
    </section>
  );
}

function CardHoje() {
  const hoje = useChegada((s) => s.hoje)!;
  const topico = useStudy((s) => s.topics.find((t) => t.id === hoje.topicId));
  const emAndamento = useFoco((s) => !!s.sessao);
  const { rodando, erro } = useTarefa(hoje.topicId ? `aula:${hoje.topicId}` : undefined);
  const r = ritmoPor(hoje.plano.ritmo);

  return (
    <section data-tour="cheguei" className="glow space-y-3 rounded border border-accent/70 bg-panel p-5">
      <div className="flex items-start gap-3">
        <Orbe estado={rodando ? 'thinking' : 'idle'} tamanho={44} />
        <div className="min-w-0 flex-1">
          <p className="fonte-titulo text-[11px] uppercase tracking-[0.25em] text-accent">Hoje</p>
          <h2 className="text-xl font-bold text-fg">{topico?.title ?? 'Escolha um tópico no Target pra eu montar o dia'}</h2>
          <p className="text-xs text-info">{hoje.porque}</p>
          <p className="mt-1 text-sm text-muted">"{hoje.plano.fala}"</p>
        </div>
      </div>
      <p className="text-xs text-muted">
        Plano: {hoje.plano.blocos} bloco(s) de {r.foco} min com {r.pausa} de pausa{hoje.plano.aquecimento ? ' · começa com 2 min de aquecimento' : ''}.
      </p>
      {hoje.plano.preparo && <Preparo preparo={hoje.plano.preparo} />}
      {rodando && <p className="text-xs text-info">Estou preparando a aula. Toma uma água, já já está pronto (pode começar mesmo assim).</p>}
      {erro && <p className="text-xs text-warn">Não consegui preparar a aula agora ({erro}). Dá pra gerar lá no professor.</p>}
      {topico && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" className="px-5 py-2.5 text-sm" onClick={comecarHoje}>
            <Play size={16} /> {emAndamento ? 'Continuar' : 'Começar'}
          </Button>
          <button type="button" onClick={() => useChegada.getState().esquecerHoje()} className="text-[11px] text-muted underline hover:text-fg">
            refazer o Cheguei
          </button>
        </div>
      )}
    </section>
  );
}

function ItemPreparo({ p, feito, onMarcar }: { p: Pratica; feito?: boolean; onMarcar?: () => void }) {
  return (
    <li className="flex items-start gap-2 text-xs">
      {onMarcar ? (
        <input type="checkbox" checked={!!feito} onChange={onMarcar} className="mt-0.5 accent-[var(--color-accent)]" aria-label={p.fazer} />
      ) : (
        <span className="mt-0.5 text-muted">·</span>
      )}
      <details className="min-w-0 flex-1">
        <summary className="cursor-pointer list-none">
          <span className={feito ? 'text-muted line-through' : 'text-fg'}>{p.fazer}</span> <span className="text-[10px] text-info">por quê?</span>
        </summary>
        <p className="mt-0.5 text-[11px] text-muted">{p.porque}</p>
      </details>
    </li>
  );
}

/** Descompressão / preparo: o que fazer antes de abrir a aula, cada um com o porquê (pra ele aprender a se preparar sozinho). */
function Preparo({ preparo }: { preparo: TipoPreparo }) {
  const [feitos, setFeitos] = useState<string[]>([]);
  const marcar = (id: string) => setFeitos((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  return (
    <div className="rounded border border-line bg-bg p-3">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-accent">
        {preparo.titulo} {preparo.minutos > 0 && <span className="text-muted">· uns {preparo.minutos} min</span>}
      </p>
      <ul className="space-y-1.5">
        {preparo.antes.map((p) => (
          <ItemPreparo key={p.id} p={p} feito={feitos.includes(p.id)} onMarcar={() => marcar(p.id)} />
        ))}
      </ul>
      {preparo.durante.length > 0 && (
        <>
          <p className="mb-1 mt-2.5 text-[10px] uppercase tracking-widest text-muted">Pra levar pro estudo</p>
          <ul className="space-y-1.5">
            {preparo.durante.map((p) => (
              <ItemPreparo key={p.id} p={p} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function CardVoltei() {
  const o = useChegada((s) => s.ondeParou)!;
  const topico = useStudy((s) => s.topics.find((t) => t.id === o.topicId)?.title);
  const [frase, setFrase] = useState('');
  const minutos = Math.max(1, Math.round((Date.now() - o.em) / 60_000));
  return (
    <section data-tour="cheguei" className="glow space-y-3 rounded border border-info/70 bg-panel p-5">
      <p className="fonte-titulo text-[11px] uppercase tracking-[0.25em] text-info">Voltou?</p>
      <p className="text-sm text-fg">
        Você parou de estudar {topico ? <b>{topico}</b> : ''} há {minutos} min. Sem procurar nada: é só voltar.
      </p>
      <Input value={frase} onChange={(e) => setFrase(e.target.value)} placeholder="Em 1 frase, sem olhar: onde a gente estava? (opcional)" />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" className="px-5 py-2.5 text-sm" onClick={() => voltar(frase)}>
          <RotateCcw size={16} /> Voltei, continua de onde parei
        </Button>
        <button type="button" onClick={() => useChegada.getState().marcarOndeParou(undefined)} className="text-[11px] text-muted underline hover:text-fg">
          não vou voltar hoje
        </button>
      </div>
    </section>
  );
}
