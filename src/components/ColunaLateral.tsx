import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';

// A "coluna lateral" do app: um lugar à direita, logo abaixo do menu de cima, onde os painéis
// (chat do professor, parêntese da base) se ENCAIXAM ao lado da página, empurrando ela, em vez
// de flutuar por cima. Fica no App (e não dentro da aba) pra a coluna começar colada no menu
// e caber inteira na tela, com o campo de digitar sempre à vista.

const useSlot = create<{ el: HTMLElement | null }>(() => ({ el: null }));

/** O lugar da coluna (no App, irmão do conteúdo numa linha flex). */
export function ColunaLateralSlot() {
  return <div ref={(el) => useSlot.setState({ el })} className="contents" />;
}

/** Põe o conteúdo na coluna lateral (sem o slot montado, não mostra nada). */
export function NaColunaLateral({ children }: { children: ReactNode }) {
  const el = useSlot((s) => s.el);
  return el ? createPortal(children, el) : null;
}
