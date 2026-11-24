import { useId, useState } from 'react';
import { cn } from '../../lib/utils';

// Gráfico de colunas do Neural-OS, no estilo terminal: a altura anda em degraus de pixel,
// o "planejado" é um contorno tracejado (referência, não dado) e o feito é a coluna cheia.
// Passar o mouse (ou tocar) mostra o valor; tem uma tabela escondida pra leitor de tela.
// Cores: limão = o que você fez; cromo = referência; âmbar = atenção (nunca vermelho).

export interface Coluna {
  /** Rótulo curto embaixo da coluna (ex.: "ter", "24"). */
  rotulo: string;
  /** Texto completo da dica (ex.: "ter 24/11"). */
  titulo: string;
  valor: number;
  /** Meta/planejado do dia: aparece como contorno tracejado. */
  referencia?: number;
  /** Coluna em âmbar (ex.: revisões atrasadas). */
  atencao?: boolean;
  /** Marca o dia de hoje (rótulo em destaque). */
  hoje?: boolean;
  /** Começo de um grupo (ex.: a segunda desta semana): linha tracejada antes da coluna. */
  divisor?: boolean;
}

const ALTURA = 96; // área das colunas, em px
const DEGRAU = 4; // a altura anda de 4 em 4 px (cara de pixel)

const degrau = (px: number) => (px <= 0 ? 0 : Math.max(DEGRAU, Math.round(px / DEGRAU) * DEGRAU));

export function GraficoColunas({
  colunas,
  unidade,
  nomeValor,
  nomeReferencia,
  className,
}: {
  colunas: Coluna[];
  unidade: string;
  /** Nome do que a coluna cheia mede (legenda e tabela), ex.: "estudado". */
  nomeValor: string;
  /** Nome da referência tracejada, ex.: "planejado". Sem: não mostra legenda dela. */
  nomeReferencia?: string;
  className?: string;
}) {
  const id = useId();
  const [foco, setFoco] = useState<number | null>(null);
  const max = Math.max(1, ...colunas.map((c) => Math.max(c.valor, c.referencia ?? 0)));
  const n = colunas.length;
  const ativo = foco !== null ? colunas[foco] : undefined;
  const fmt = (v: number) => `${Math.round(v)} ${unidade}`;

  return (
    <figure className={cn('relative', className)} onMouseLeave={() => setFoco(null)}>
      {/* Legenda: só quando há duas coisas pra distinguir. */}
      {nomeReferencia && (
        <figcaption className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 bg-accent" aria-hidden /> {nomeValor}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 border border-dashed border-muted" aria-hidden /> {nomeReferencia}
          </span>
        </figcaption>
      )}

      <div className="relative" style={{ height: ALTURA }}>
        {/* Régua: só o topo (máximo) e a base, bem apagadas. */}
        <span className="absolute right-0 top-0 -translate-y-1/2 text-[10px] tabular-nums text-muted/80">{fmt(max)}</span>
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-line/60" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 border-t border-line" aria-hidden />

        <div className="absolute inset-0 flex items-end gap-[2px] pr-10" aria-hidden>
          {colunas.map((c, i) => {
            const h = degrau((c.valor / max) * ALTURA);
            const hr = c.referencia ? degrau((c.referencia / max) * ALTURA) : 0;
            return (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setFoco(i)}
                onFocus={() => setFoco(i)}
                onClick={() => setFoco(i)}
                className={cn('relative flex h-full min-w-0 flex-1 items-end justify-center', c.divisor && 'border-l border-dashed border-line')}
              >
                {/* A área de toque é a coluna inteira (maior que a barra); a barra tem no máximo 40 px. */}
                <span className="relative h-full w-[76%] max-w-10">
                  {hr > 0 && <span className="absolute inset-x-0 bottom-0 border border-b-0 border-dashed border-muted/70" style={{ height: hr }} />}
                  {h > 0 && (
                    <span
                      className={cn('grafico-coluna absolute inset-x-0 bottom-0 rounded-t-[2px]', c.atencao ? 'bg-warn' : 'bg-accent', foco !== null && foco !== i && 'opacity-40')}
                      style={{ height: h, animationDelay: `${Math.min(i, 13) * 25}ms` }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Dica do valor: em cima da coluna escolhida. */}
        {ativo && foco !== null && (
          <div
            role="status"
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded border border-line bg-bg px-2 py-1 text-[11px] shadow-lg"
            style={{ left: `calc((100% - 2.5rem) * ${(foco + 0.5) / n})` }}
          >
            <span className="text-muted">{ativo.titulo} · </span>
            <b className="tabular-nums text-fg">{fmt(ativo.valor)}</b>
            {ativo.referencia ? <span className="text-muted"> de {fmt(ativo.referencia)}</span> : null}
          </div>
        )}
      </div>

      {/* Rótulos embaixo: hoje em destaque. */}
      <div className="mt-1 flex gap-[2px] pr-10" aria-hidden>
        {colunas.map((c, i) => (
          <span key={i} className={cn('min-w-0 flex-1 truncate text-center text-[10px] uppercase', c.hoje ? 'font-bold text-accent' : 'text-muted')}>
            {/* Muitas colunas no celular: só a 1ª letra (o nome inteiro fica na dica). */}
            {n > 8 ? (
              <>
                <span className="sm:hidden">{c.rotulo.slice(0, 1)}</span>
                <span className="hidden sm:inline">{c.rotulo}</span>
              </>
            ) : (
              c.rotulo
            )}
          </span>
        ))}
      </div>

      {/* Os mesmos números em tabela, pra leitor de tela. */}
      {/* Embrulhada numa div: tabela ignora o width de 1 px do sr-only e alargava a página no celular. */}
      <div className="sr-only">
      <table aria-labelledby={id}>
        <caption id={id}>
          {nomeValor}
          {nomeReferencia ? ` e ${nomeReferencia}` : ''} por dia, em {unidade}
        </caption>
        <thead>
          <tr>
            <th>dia</th>
            <th>{nomeValor}</th>
            {nomeReferencia && <th>{nomeReferencia}</th>}
          </tr>
        </thead>
        <tbody>
          {colunas.map((c, i) => (
            <tr key={i}>
              <td>{c.titulo}</td>
              <td>{Math.round(c.valor)}</td>
              {nomeReferencia && <td>{Math.round(c.referencia ?? 0)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}

/**
 * Medidor de LED (pixel): blocos separados que enchem a linha, acesos na cor da matéria.
 * Usado no domínio por matéria. O número sempre vai escrito ao lado (a cor nunca fala sozinha).
 */
export function MedidorLed({ valor, cor, celulas = 20 }: { valor: number; cor: string; celulas?: number }) {
  const v = Math.min(100, Math.max(0, valor));
  // Qualquer domínio acima de zero acende pelo menos 1 bloco (2% não pode parecer 0%).
  const acesas = v > 0 ? Math.max(1, Math.round((v / 100) * celulas)) : 0;
  return (
    <span className="flex h-2.5 min-w-0 flex-1 gap-[2px]" aria-hidden>
      {Array.from({ length: celulas }, (_, i) => (
        <span key={i} className={cn('h-full min-w-0 flex-1', i < acesas ? '' : 'bg-line')} style={i < acesas ? { background: cor } : undefined} />
      ))}
    </span>
  );
}
