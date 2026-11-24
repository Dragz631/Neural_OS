import { useEffect, useState } from 'react';
import { cn } from '../lib/utils';

// "Pensando" em ASCII: um bloco de luz que varre uma régua de terminal, ida e volta.
// Diz que a IA está trabalhando (não é enfeite: some quando a resposta chega).
// Sem movimento (reduced-motion ou "Movimento: nenhum" em Aparência): régua parada.

const LARGURA = 12;
const RASTRO = ['█', '▓', '▒', '░'];

function quadro(pos: number): string {
  let s = '';
  for (let i = 0; i < LARGURA; i++) {
    const d = Math.abs(i - pos);
    s += d < RASTRO.length ? RASTRO[d] : '·';
  }
  return `[${s}]`;
}

function semMovimento(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.mov === 'nenhum';
}

export function Pensando({ texto, className }: { texto: string; className?: string }) {
  const [t, setT] = useState(0);
  const parado = semMovimento();
  useEffect(() => {
    if (parado) return;
    const id = setInterval(() => setT((x) => x + 1), 90);
    return () => clearInterval(id);
  }, [parado]);
  // Vai e volta (ping-pong) pela régua.
  const ciclo = (LARGURA - 1) * 2;
  const p = t % ciclo;
  const pos = p < LARGURA ? p : ciclo - p;
  return (
    <p role="status" className={cn('flex items-center gap-2 text-xs text-muted', className)}>
      <span className="ascii-carga text-[11px] leading-none" aria-hidden>
        {parado ? `[${'·'.repeat(LARGURA)}]` : quadro(pos)}
      </span>
      <span>
        {texto}
        <span className="cursor-blink" aria-hidden />
      </span>
    </p>
  );
}
