// "Cheguei" (Hugo, 14/11/2026): o aluno chega, aperta UM botão e já sabe o que fazer.
// Ele conta o que fez ao chegar (banho, comeu, ficou no reels...), a energia e o tempo que tem;
// daqui sai o plano do dia: o ritmo do estudo guiado, quantos blocos, se começa com um
// aquecimento (cabeça dispersa) e o que o professor precisa saber pra montar a aula.

import { ritmoPor, type IdRitmo } from './foco';
import { prepararCabeca, type Preparo } from './neuro';
import type { Energy } from './types';

export type EfeitoAntes = 'descansado' | 'disperso' | 'cansado' | 'neutro';

export const ANTES: { id: string; rotulo: string; efeito: EfeitoAntes }[] = [
  { id: 'banho', rotulo: 'Tomei banho', efeito: 'descansado' },
  { id: 'comi', rotulo: 'Comi', efeito: 'neutro' },
  { id: 'descansei', rotulo: 'Descansei sem tela (música, deitado)', efeito: 'descansado' },
  { id: 'reels', rotulo: 'Fiquei no celular / reels', efeito: 'disperso' },
  { id: 'abas', rotulo: 'Abri o PC e me perdi em abas', efeito: 'disperso' },
  { id: 'trabalho', rotulo: 'Cheguei do trabalho direto', efeito: 'cansado' },
  { id: 'nada', rotulo: 'Nada ainda, vim direto', efeito: 'neutro' },
];

export const TEMPOS = [15, 30, 60, 90] as const;

export interface Chegada {
  antes: string[];
  energia: Energy;
  minutos: number;
}

export interface PlanoDaChegada {
  ritmo: IdRitmo;
  blocos: number;
  /** Cabeça dispersa (reels, abas): 2 min de aquecimento antes do assunto novo. */
  aquecimento: boolean;
  /** O que o professor diz quando o plano fica pronto. */
  fala: string;
  /** O que entra no pedido da aula (como ele chegou hoje). */
  paraAula: string;
  /** Descompressão / preparo da cabeça (regras fixas de neurociência, domain/neuro.ts). Planos antigos não têm. */
  preparo?: Preparo;
}

const efeitos = (c: Chegada) => new Set(c.antes.map((id) => ANTES.find((a) => a.id === id)?.efeito ?? 'neutro'));

export function planoDaChegada(c: Chegada): PlanoDaChegada {
  const e = efeitos(c);
  const disperso = e.has('disperso');
  const cansado = c.energia === 1 || e.has('cansado');
  const ritmo: IdRitmo = cansado ? 'cansado' : c.energia === 3 && !disperso ? 'profundo' : 'classico';
  // Arredonda pro mais perto (30 min no ritmo 15/3 = 2 blocos, uns 33 min), em vez de sempre pra baixo.
  const rr = ritmoPor(ritmo);
  let blocos = Math.min(6, Math.max(1, Math.round((c.minutos + rr.pausa) / (rr.foco + rr.pausa))));
  // Nunca passa muito do tempo que ele tem (até uns 15% a mais).
  while (blocos > 1 && blocos * rr.foco + (blocos - 1) * rr.pausa > c.minutos * 1.15) blocos -= 1;
  const fala = cansado
    ? 'Dia puxado, né? Então hoje é leve: blocos curtos, uma coisa nova só, e pausa de verdade.'
    : disperso
      ? 'A cabeça ainda tá no celular, normal. A gente começa com 2 minutinhos de aquecimento pra ligar o foco, depois entra no assunto.'
      : e.has('descansado')
        ? 'Chegou descansado: ótimo momento pra aprender coisa nova. Bora?'
        : 'Bora: tá tudo pronto, é só começar.';
  const partes = [
    cansado ? 'Ele chegou CANSADO: aula curta, uma ideia principal só, muito exemplo concreto e desenho, nada de parágrafo longo.' : '',
    disperso ? 'Ele veio do celular/abas (cabeça DISPERSA): comece com um aquecimento de 2 minutos (uma pergunta fácil ou curiosidade que puxa a atenção pro assunto) antes do conteúdo novo.' : '',
    e.has('descansado') && !cansado ? 'Ele chegou descansado: dá pra ir um pouco mais fundo.' : '',
    `Ele tem uns ${c.minutos} minutos hoje (${blocos} bloco(s) de ${ritmoPor(ritmo).foco} min): a aula cabe nisso.`,
  ].filter(Boolean);
  const preparo = prepararCabeca({ disperso, cansado, descansado: e.has('descansado'), abas: c.antes.includes('abas'), energia: c.energia, minutos: c.minutos });
  partes.push(`Antes de começar ele faz o preparo "${preparo.titulo}" (${preparo.antes.map((x) => x.id).join(', ')}).`);
  return { ritmo, blocos, aquecimento: disperso, fala, paraAula: `COMO ELE CHEGOU HOJE: ${partes.join(' ')}`, preparo };
}
