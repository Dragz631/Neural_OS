import { useSyncExternalStore } from 'react';

// Largura da janela, atualizada quando ela muda (girar o tablet, redimensionar no PC).

const assinar = (aviso: () => void) => {
  window.addEventListener('resize', aviso);
  return () => window.removeEventListener('resize', aviso);
};

export function useLarguraTela(): number {
  return useSyncExternalStore(
    assinar,
    () => window.innerWidth,
    () => 1200,
  );
}

/** Tamanho de tela: celular (< 768), tablet em pé (768 a 1023) ou PC/tablet deitado (1024+). */
export function useTela(): 'celular' | 'tablet' | 'pc' {
  const w = useLarguraTela();
  return w < 768 ? 'celular' : w < 1024 ? 'tablet' : 'pc';
}
