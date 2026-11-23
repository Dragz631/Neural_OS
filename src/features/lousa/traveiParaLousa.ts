import { convertToExcalidrawElements } from '@excalidraw/excalidraw';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import { cenaParaElementos, quebrar } from '../professor/aulaParaQuadro';
import { NOME_ORIGEM, type CartaTravei } from '../../store/cartas';
import { idbSet } from '../../services/idb';
import { useBoards } from './boardsStore';
import { loadScene, type SavedScene } from './sceneStorage';
import { paletaQuadro } from './temaQuadro';

// A carta "Travei aqui" vai pra Lousa dele: uma lousa por tópico, no grupo do professor.
// Cada carta entra à direita das anteriores, com o "de onde veio" em cima (nada solto).

type Esqueleto = Parameters<typeof convertToExcalidrawElements>[0] extends (infer T)[] | null ? T : never;

const LARGURA = 560;

/** Os elementos da carta, começando em (0, 0). */
export function cartaParaElementos(c: CartaTravei): ExcalidrawElement[] {
  const p = paletaQuadro();
  const f = { fontFamily: p.fonte };
  const quando = new Date(c.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const e: Esqueleto[] = [];
  let y = 24;
  e.push({ type: 'text', x: 24, y, text: 'TRAVEI AQUI', fontSize: 14, strokeColor: p.aviso, ...f });
  y += 26;
  const onde = quebrar(`${c.materia ? `${c.materia} › ` : ''}${c.topico} · ${NOME_ORIGEM[c.origem]} · ${quando}`, 60);
  e.push({ type: 'text', x: 24, y, text: onde, fontSize: 14, strokeColor: p.mutado, ...f });
  y += onde.split('\n').length * 19 + 14;
  const trecho = quebrar(`“${c.trecho.slice(0, 400)}”`, 56);
  e.push({ type: 'text', x: 24, y, text: trecho, fontSize: 18, strokeColor: p.texto, ...f });
  y += trecho.split('\n').length * 24 + 20;
  if (c.texto) {
    const resp = quebrar(c.texto, 56);
    e.push({ type: 'text', x: 24, y, text: resp, fontSize: 16, strokeColor: p.destaque, ...f });
    y += resp.split('\n').length * 21 + 24;
  }
  const textos = convertToExcalidrawElements(e, { regenerateIds: true });
  const desenho = c.cena ? cenaParaElementos(c.topico, c.cena).map((el) => ({ ...el, x: el.x + 24, y: el.y + y })) : [];
  const fundo = desenho.reduce((m, el) => Math.max(m, el.y + el.height), y) + 24;
  const largura = Math.max(LARGURA, desenho.reduce((m, el) => Math.max(m, el.x + el.width), 0) + 24);
  const moldura = convertToExcalidrawElements(
    [{ type: 'rectangle', x: 0, y: 0, width: largura, height: fundo, strokeColor: p.aviso, strokeWidth: 2, strokeStyle: 'dashed', roundness: p.arredondado ? { type: 3 } : null }],
    { regenerateIds: true },
  );
  return [...moldura, ...textos, ...desenho];
}

/** Desenha a carta na lousa do tópico (grupo do professor). Devolve o id da lousa. */
export async function guardarCartaNaLousa(c: CartaTravei): Promise<string> {
  const id = useBoards.getState().quadroTravei(c.topicId, c.topico);
  const cena: SavedScene = (await loadScene(id)) ?? { elements: [], appState: {}, files: {} };
  const vivos = cena.elements.filter((el) => !el.isDeleted);
  const direita = vivos.reduce((m, el) => Math.max(m, el.x + el.width), -Infinity);
  const dx = Number.isFinite(direita) ? direita + 120 : 0;
  const novos = cartaParaElementos(c).map((el) => ({ ...el, x: el.x + dx }));
  const elements = [...cena.elements, ...novos];
  await idbSet(`lousa:${id}`, { ...cena, elements });
  useBoards.getState().touch(id, vivos.length + novos.length);
  return id;
}
