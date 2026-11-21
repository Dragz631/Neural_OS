// O lado neurocientista do Prof. A.Ilson (Hugo, 20/11/2026): ele sabe como o cérebro aprende
// e usa isso a favor do aluno. Em vez da IA inventar a cada vez, um conjunto FIXO de práticas
// com base em estudo. O professor escolhe pelo jeito que o aluno chegou e explica em 1 frase,
// pra ele aprender a se preparar sozinho (não só obedecer).

export interface Pratica {
  id: string;
  /** O que fazer, curto e concreto. */
  fazer: string;
  /** Por quê, em 1 frase, sem exagero. */
  porque: string;
  minutos: number;
}

export const PRATICAS = {
  celular: { id: 'celular', fazer: 'Celular longe: em outro cômodo ou na gaveta, não só virado.', porque: 'Só ter o celular à vista já puxa um pouco da sua atenção, mesmo sem tocar nele.', minutos: 1 },
  abas: { id: 'abas', fazer: 'Fecha as outras abas e janelas. Fica só o Neural-OS.', porque: 'Cada vez que você troca de coisa, a cabeça leva um tempo pra voltar pro assunto.', minutos: 1 },
  lembrar: { id: 'lembrar', fazer: 'Sem olhar nada: escreve em 1 minuto o que você lembra da última aula.', porque: 'Puxar da memória fortalece a lembrança muito mais do que reler.', minutos: 2 },
  agua: { id: 'agua', fazer: 'Um copo d\'água.', porque: 'Até pouca desidratação já atrapalha a concentração.', minutos: 1 },
  respirar: { id: 'respirar', fazer: 'Respira devagar por 1 minuto, soltando o ar mais devagar do que puxa.', porque: 'Soltar o ar devagar ajuda o corpo a sair do modo correria do dia.', minutos: 2 },
  mexer: { id: 'mexer', fazer: '5 minutos de movimento: anda, alonga, sobe uma escada.', porque: 'Um pouco de exercício leve deixa a atenção melhor logo depois.', minutos: 5 },
  pausa: { id: 'pausa', fazer: 'Na pausa, nada de tela: levanta e olha pra longe.', porque: 'Pausa no celular não descansa a atenção, só troca de estímulo.', minutos: 0 },
  sono: { id: 'sono', fazer: 'Hoje é pouco, e tudo bem: estuda o combinado e dorme cedo.', porque: 'É dormindo que o cérebro guarda o que você aprendeu no dia.', minutos: 0 },
} satisfies Record<string, Pratica>;

export interface Preparo {
  /** "Descompressão", "Ligando o foco" ou "Preparando a cabeça". */
  titulo: string;
  /** O que fazer antes de começar (no máximo 3). */
  antes: Pratica[];
  /** Pra levar pro estudo (pausa, sono). */
  durante: Pratica[];
  minutos: number;
}

/** O preparo do dia, pelo que ele fez ao chegar e pela energia. Regra fixa, sem IA. */
export function prepararCabeca(o: { disperso: boolean; cansado: boolean; descansado: boolean; abas: boolean; energia: 1 | 2 | 3; minutos: number }): Preparo {
  const p = PRATICAS;
  let titulo: string;
  let antes: Pratica[];
  if (o.cansado) {
    titulo = 'Descompressão antes de estudar';
    antes = o.minutos >= 30 ? [p.agua, p.respirar, p.mexer] : [p.agua, p.respirar];
  } else if (o.disperso) {
    titulo = 'Ligando o foco';
    antes = [p.celular, ...(o.abas ? [p.abas] : []), p.lembrar].slice(0, 3);
  } else {
    titulo = 'Preparando a cabeça';
    antes = o.descansado ? [p.celular, p.lembrar] : [p.agua, p.celular, p.lembrar];
  }
  const durante = [p.pausa, ...(o.energia === 1 ? [p.sono] : [])];
  return { titulo, antes, durante, minutos: antes.reduce((n, x) => n + x.minutos, 0) };
}
