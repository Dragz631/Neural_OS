import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Star, X } from 'lucide-react';
import { addDays, formatShort, toLocalDate, weekStartOf } from '../../domain/dates';
import { resumoDaSemana, semanaDoFeedback } from '../../domain/feedbackSemana';
import { horas } from '../../domain/prontidao';
import { useDiarioSemana } from '../../store/diarioSemana';
import { useNav } from '../../store/nav';
import { useStudy } from '../../store/study';
import { Button } from '../../components/ui';
import { cn } from '../../lib/utils';

// Tela de fim de semana, estilo "missão cumprida" de jogo de mundo aberto: o título grande
// entra, as linhas do placar aparecem uma por uma, as estrelas acendem no fim.

/** Número que conta do zero até o valor (some se a pessoa pediu menos movimento). */
function Conta({ ate, formato = String }: { ate: number; formato?: (n: number) => string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || ate === 0) {
      setN(ate);
      return;
    }
    const inicio = performance.now();
    let id = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - inicio) / 900);
      setN(Math.round(ate * (1 - (1 - p) ** 3)));
      if (p < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [ate]);
  return <>{formato(n)}</>;
}

function Linha({ nome, i, children, sub }: { nome: string; i: number; children: React.ReactNode; sub?: string }) {
  return (
    <li className="feedback-linha" style={{ animationDelay: `${600 + i * 160}ms` }}>
      <div className="flex items-baseline gap-2">
        <span className="shrink-0 text-sm uppercase tracking-widest text-muted">{nome}</span>
        <span className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-line" />
        <span className="shrink-0 text-right text-lg font-bold text-fg">{children}</span>
      </div>
      {sub && <p className="mt-0.5 text-right text-xs text-muted">{sub}</p>}
    </li>
  );
}

export function FeedbackSemana({ weekStart, onClose }: { weekStart: string; onClose: () => void }) {
  const sessions = useStudy((s) => s.sessions);
  const topics = useStudy((s) => s.topics);
  const subjects = useStudy((s) => s.subjects);
  const diario = useDiarioSemana((s) => s.semanas[weekStart]);
  const go = useNav((s) => s.go);
  const r = useMemo(() => resumoDaSemana({ weekStart, sessions, topics, subjects, diario }), [weekStart, sessions, topics, subjects, diario]);

  useEffect(() => {
    useDiarioSemana.getState().marcarVisto(weekStart);
    const k = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [weekStart, onClose]);

  const d = r.diario;
  const linhas: { nome: string; valor: React.ReactNode; sub?: string }[] = [
    { nome: 'Tempo estudado', valor: <Conta ate={r.minutos} formato={horas} />, sub: r.minutosAntes ? `semana anterior: ${horas(r.minutosAntes)}` : undefined },
    { nome: 'Dias estudando', valor: <><Conta ate={r.dias} /> de 7</> },
    { nome: 'Assuntos provados', valor: <Conta ate={r.provados.length} />, sub: r.provados.slice(0, 3).map((p) => `${p.titulo} (${p.nota})`).join(' · ') || undefined },
  ];
  if (r.melhor) linhas.push({ nome: 'Melhor exercício', valor: <><Conta ate={r.melhor.nota} /> pts</>, sub: `${r.melhor.tipo} de ${r.melhor.titulo} · em ${horas(r.melhor.minutos)}` });
  if (d.tabuadaAcertos + d.tabuadaErros > 0)
    linhas.push({ nome: 'Tabuada', valor: <><Conta ate={d.tabuadaAcertos} /> acertos</>, sub: `${d.tabuadaErros} erro(s)${d.tabuadaMelhorMs ? ` · mais rápida em ${(d.tabuadaMelhorMs / 1000).toFixed(1)} s` : ''}` });
  if (d.feedRodadas > 0)
    linhas.push({ nome: 'Feed', valor: <><Conta ate={d.feedRodadas} /> rodada(s)</>, sub: `${d.feedCartoes} cartões · ${Math.round((d.feedAcertos / Math.max(1, d.feedCartoes)) * 100)}% de acerto · combo ${d.melhorCombo}` });
  if (d.trofeus.length) linhas.push({ nome: 'Conquistas', valor: <Conta ate={d.trofeus.length} />, sub: d.trofeus.map((t) => t.nome).join(' · ') });
  if (r.xp > 0) linhas.push({ nome: 'XP de aprendizado', valor: <>+<Conta ate={r.xp} /></> });

  const atrasoEstrelas = 600 + linhas.length * 160 + 200;

  return createPortal(
    <div role="dialog" aria-label="Como foi a semana" className="feedback-fundo fixed inset-0 z-50 overflow-y-auto bg-bg/95 p-4 backdrop-blur-sm sm:p-10">
      <button type="button" onClick={onClose} className="fixed right-4 top-4 z-10 rounded border border-line bg-panel p-2 text-muted hover:text-fg" aria-label="Fechar">
        <X size={18} />
      </button>
      <div className="mx-auto max-w-2xl pt-6 sm:pt-12">
        <p className="fonte-titulo text-center text-[11px] font-bold uppercase tracking-[0.35em] text-muted">
          semana de {formatShort(weekStart)} a {formatShort(addDays(weekStart, 6))}
        </p>
        <h1 className="feedback-titulo fonte-titulo mt-3 text-center text-4xl font-black uppercase italic leading-none text-accent sm:text-6xl">
          {r.minutos > 0 ? 'Semana concluída' : 'Semana em pausa'}
        </h1>
        <div className="mt-4 flex justify-center gap-1.5" aria-label={`${r.estrelas} de 5 estrelas`}>
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              size={26}
              className={cn('feedback-estrela', i < r.estrelas ? 'fill-warn text-warn' : 'text-line')}
              style={{ animationDelay: `${atrasoEstrelas + i * 120}ms` }}
            />
          ))}
        </div>

        <ul className="mt-8 space-y-3 rounded border border-line bg-panel/80 p-5">
          {linhas.map((l, i) => (
            <Linha key={l.nome} nome={l.nome} i={i} sub={l.sub}>
              {l.valor}
            </Linha>
          ))}
        </ul>

        {r.porMateria.length > 1 && (
          <div className="feedback-linha mt-4" style={{ animationDelay: `${atrasoEstrelas}ms` }}>
            <p className="mb-1.5 text-[10px] uppercase tracking-widest text-muted">Onde foi o tempo</p>
            <div className="flex h-2 overflow-hidden rounded bg-bg">
              {r.porMateria.map((m, i) => (
                <div key={m.nome} title={`${m.nome}: ${horas(m.minutos)}`} style={{ width: `${(m.minutos / Math.max(1, r.minutos)) * 100}%`, background: ['var(--color-accent)', 'var(--color-info)', 'var(--color-warn)', 'var(--color-muted)'][i % 4] }} />
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">{r.porMateria.map((m) => `${m.nome} ${horas(m.minutos)}`).join(' · ')}</p>
          </div>
        )}

        <p className="feedback-linha mt-6 text-center text-base text-fg" style={{ animationDelay: `${atrasoEstrelas + 700}ms` }}>
          {r.frase}
        </p>
        <div className="feedback-linha mt-6 flex flex-wrap justify-center gap-2 pb-10" style={{ animationDelay: `${atrasoEstrelas + 900}ms` }}>
          <Button
            variant="primary"
            onClick={() => {
              onClose();
              go('horario');
            }}
          >
            Planejar a próxima semana
          </Button>
          <Button onClick={onClose}>Fechar</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** No domingo (ou na segunda, se ele não viu) a tela abre sozinha uma vez no Lobby. */
export function FeedbackAutomatico() {
  const visto = useDiarioSemana((s) => s.visto);
  const hoje = toLocalDate();
  const dia = new Date().getDay();
  const ws = semanaDoFeedback(weekStartOf(hoje), dia === 0);
  const estudou = useStudy((s) => s.sessions.some((x) => x.date >= ws && x.date <= addDays(ws, 6)));
  // Decide uma vez ao abrir: a própria tela marca "visto", e isso não pode fechá-la.
  const [abrir, setAbrir] = useState(() => visto !== ws && (dia === 0 || dia === 1));
  if (!abrir || !estudou) return null;
  return <FeedbackSemana weekStart={ws} onClose={() => setAbrir(false)} />;
}
