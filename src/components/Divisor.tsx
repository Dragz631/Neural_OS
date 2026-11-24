import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '../lib/utils';

/**
 * A barrinha de arrastar entre duas colunas (tela dividida). Arrasta com mouse ou dedo,
 * ou foca e usa as setas (Shift = passo maior). Duplo clique volta ao tamanho padrão.
 * `aoMover` recebe quantos px andou desde que começou a arrastar (positivo = pra direita).
 */
export function Divisor({
  rotulo,
  valor,
  min,
  max,
  aoComecar,
  aoMover,
  aoTeclar,
  aoResetar,
  className,
}: {
  rotulo: string;
  valor: number;
  min: number;
  max: number;
  aoComecar: () => void;
  aoMover: (dx: number) => void;
  /** Setas do teclado: passo em px (negativo = esquerda). */
  aoTeclar: (passo: number) => void;
  aoResetar?: () => void;
  className?: string;
}) {
  const inicio = useRef<number | null>(null);

  const descer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    inicio.current = e.clientX;
    aoComecar();
    document.documentElement.classList.add('arrastando-divisor');
  };
  const mover = (e: PointerEvent<HTMLDivElement>) => {
    if (inicio.current === null) return;
    aoMover(e.clientX - inicio.current);
  };
  const soltar = () => {
    inicio.current = null;
    document.documentElement.classList.remove('arrastando-divisor');
  };
  const teclar = (e: KeyboardEvent<HTMLDivElement>) => {
    const passo = e.shiftKey ? 64 : 16;
    if (e.key === 'ArrowLeft') aoTeclar(-passo);
    else if (e.key === 'ArrowRight') aoTeclar(passo);
    else if (e.key === 'Home' && aoResetar) aoResetar();
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={rotulo}
      aria-valuenow={Math.round(valor)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={`${rotulo}: arraste (ou use as setas). Duplo clique volta ao padrão.`}
      onPointerDown={descer}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onKeyDown={teclar}
      onDoubleClick={aoResetar}
      className={cn('divisor group relative flex w-3 shrink-0 cursor-col-resize touch-none select-none items-center justify-center outline-none', className)}
    >
      <span className="divisor-trilho h-full w-px bg-line transition-colors group-hover:bg-accent group-focus-visible:bg-accent" />
      <span className="divisor-pega absolute top-1/2 grid h-10 w-2.5 -translate-y-1/2 place-items-center rounded-full border border-line bg-panel text-[8px] leading-none text-muted transition-colors group-hover:border-accent group-hover:text-accent group-focus-visible:border-accent group-focus-visible:text-accent" aria-hidden>
        ⋮
      </span>
    </div>
  );
}
