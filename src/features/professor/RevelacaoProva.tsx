import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { FastForward, MessageCircleQuestion, PenLine, Volume2, VolumeX, X } from 'lucide-react';
import { Orbe } from '../../components/Orbe';
import { Button } from '../../components/ui';
import { semMovimento } from '../lobby/feed/jogos/ascii';
import { aprovou, NOTA_MINIMA } from '../../domain/prova';
import type { StudySession } from '../../domain/types';
import { cn } from '../../lib/utils';

// A correção da prova "acontecendo" (Hugo, 24/11/2026): ao entregar, abre por cima da tela e o
// professor fala o feedback (a nota subindo, o que acertou, o que faltou), letra por letra.
// No fim, "Rever com o professor" fecha e volta pro quadro com o chat já explicando o que faltou.

interface Revelacao {
  sessao?: StudySession;
  topicId?: string;
  mostrar: (topicId: string, s: StudySession) => void;
  fechar: () => void;
}

export const useRevelacaoProva = create<Revelacao>()((set) => ({
  mostrar: (topicId, sessao) => set({ topicId, sessao }),
  fechar: () => set({ topicId: undefined, sessao: undefined }),
}));

type Linha = { tipo: 'fala' | 'nota' | 'item-ok' | 'item-falta' | 'titulo'; texto: string };

const CHAVE_SOM = 'neural-os-aparelho.prova-som';
const lerSom = () => {
  try {
    return localStorage.getItem(CHAVE_SOM) === '1';
  } catch {
    return false;
  }
};

function roteiro(s: StudySession): Linha[] {
  const nota = s.score ?? 0;
  const passou = aprovou(nota);
  const l: Linha[] = [{ tipo: 'fala', texto: passou ? 'Corrigi a sua prova. Olha só:' : 'Corrigi a sua prova. Vamos ver juntos, sem pressa:' }, { tipo: 'nota', texto: String(nota) }];
  if (s.pontosFortes?.length) {
    l.push({ tipo: 'titulo', texto: '✅ O que você acertou' });
    for (const p of s.pontosFortes.slice(0, 5)) l.push({ tipo: 'item-ok', texto: p });
  }
  if (s.lacunas?.length) {
    l.push({ tipo: 'titulo', texto: passou ? '🔧 Pra deixar redondo' : '🔧 O que faltou' });
    for (const p of s.lacunas.slice(0, 5)) l.push({ tipo: 'item-falta', texto: p });
  }
  if (passou && s.correcao) l.push({ tipo: 'fala', texto: `📝 ${s.correcao}` });
  l.push({
    tipo: 'fala',
    texto: passou ? `Passou${s.xp ? `: +${s.xp} XP` : ''}. Vou lembrar de como você aprendeu isso.` : `Precisa de ${NOTA_MINIMA}. Bora rever só o que faltou, de outro jeito, e você tenta de novo.`,
  });
  return l;
}

/** Quantas letras por quadro (~60 por segundo). */
const LETRAS = 1;
const PAUSA_MS = 380;

export function RevelacaoProva({ topicId, onRever }: { topicId: string; onRever: (s: StudySession) => void }) {
  const sessao = useRevelacaoProva((s) => (s.topicId === topicId ? s.sessao : undefined));
  if (!sessao) return null;
  return <Tela key={sessao.id} s={sessao} onRever={onRever} />;
}

function Tela({ s, onRever }: { s: StudySession; onRever: (s: StudySession) => void }) {
  const linhas = useMemo(() => roteiro(s), [s]);
  const parado = semMovimento();
  const [linha, setLinha] = useState(parado ? linhas.length : 0);
  const [letras, setLetras] = useState(0);
  const [notaVista, setNotaVista] = useState(parado ? (s.score ?? 0) : 0);
  const [som, setSom] = useState(lerSom);
  const fim = linha >= linhas.length;
  const nota = s.score ?? 0;
  const passou = aprovou(nota);
  const rolagem = useRef<HTMLDivElement>(null);

  // Máquina de escrever: uma linha por vez; a nota sobe contando.
  useEffect(() => {
    if (fim) return;
    const atual = linhas[linha];
    if (atual.tipo === 'nota') {
      const inicio = performance.now();
      let raf = 0;
      const passo = (t: number) => {
        const k = Math.min(1, (t - inicio) / 1100);
        setNotaVista(Math.round(nota * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(passo);
        else setTimeout(() => setLinha((n) => n + 1), PAUSA_MS + 200);
      };
      raf = requestAnimationFrame(passo);
      return () => cancelAnimationFrame(raf);
    }
    if (letras < atual.texto.length) {
      const id = setTimeout(() => setLetras((n) => n + LETRAS), 16);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => {
      setLinha((n) => n + 1);
      setLetras(0);
    }, PAUSA_MS);
    return () => clearTimeout(id);
  }, [fim, linha, letras, linhas, nota]);

  useEffect(() => {
    const el = rolagem.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [linha, letras]);

  // Voz (opcional): lê o roteiro inteiro em português.
  useEffect(() => {
    if (!som || !('speechSynthesis' in window)) return;
    const texto = linhas.map((l) => (l.tipo === 'nota' ? `Nota ${l.texto}.` : l.texto.replace(/[✅🔧📝]/gu, ''))).join(' ');
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'pt-BR';
    u.rate = 1.05;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    return () => window.speechSynthesis.cancel();
  }, [som, linhas]);

  // Esc fecha.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && useRevelacaoProva.getState().fechar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  const pular = () => {
    setLinha(linhas.length);
    setNotaVista(nota);
  };
  const trocarSom = () => {
    setSom((v) => {
      try {
        localStorage.setItem(CHAVE_SOM, v ? '0' : '1');
      } catch {
        // sem armazenamento: vale só agora
      }
      return !v;
    });
  };
  const fechar = () => useRevelacaoProva.getState().fechar();
  const irProQuadro = () => {
    fechar();
    // Espera a tela fechar e a aula voltar a aparecer (depois da prova "sem olhar") pra rolar até o quadro.
    setTimeout(() => document.querySelector('[data-tour="quadro"]')?.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' }), 60);
  };

  const cor = passou ? 'text-accent' : 'text-warn';

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-bg/85 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Correção da prova">
      <div className={cn('revelacao-entra flex max-h-[92dvh] w-full max-w-xl flex-col rounded-lg border-2 bg-panel shadow-2xl', passou ? 'border-accent/70' : 'border-warn/70')}>
        <header className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Orbe estado={fim ? 'idle' : 'speaking'} tamanho={44} />
          <div className="min-w-0 flex-1 font-mono">
            <p className={cn('text-[11px] uppercase tracking-[0.25em]', cor)}>╔═ prova corrigida ═╗</p>
            <p className="text-xs text-muted">Prof. A.Ilson {fim ? '' : 'falando…'}</p>
          </div>
          <button type="button" onClick={trocarSom} className="toque-icone rounded text-muted hover:text-accent" title={som ? 'Parar a voz' : 'Ouvir o professor (voz do navegador)'} aria-label={som ? 'Parar a voz' : 'Ouvir o professor'}>
            {som ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button type="button" onClick={fechar} className="toque-icone rounded text-muted hover:text-fg" title="Fechar (Esc)" aria-label="Fechar">
            <X size={16} />
          </button>
        </header>

        <div ref={rolagem} onClick={fim ? undefined : pular} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4" title={fim ? undefined : 'Toque pra mostrar tudo'}>
          {linhas.slice(0, Math.min(linha + 1, linhas.length)).map((l, i) => {
            const texto = i < linha ? l.texto : l.texto.slice(0, letras);
            if (l.tipo === 'nota')
              return (
                <div key={i} className="py-2 text-center font-mono">
                  <div className={cn('text-6xl font-bold tabular-nums', i < linha || fim ? cor : 'text-fg')}>{notaVista}</div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                    <div className={cn('h-full rounded-full transition-[width] duration-100', passou ? 'bg-accent' : 'bg-warn')} style={{ width: `${notaVista}%` }} />
                  </div>
                  <div className="mt-1 text-[10px] uppercase tracking-widest text-muted">
                    nota · mínimo {NOTA_MINIMA} {(i < linha || fim) && <b className={cor}>· {passou ? 'passou' : 'ainda não'}</b>}
                  </div>
                </div>
              );
            if (l.tipo === 'titulo') return <p key={i} className="pt-2 text-xs font-bold uppercase tracking-widest text-muted">{texto}</p>;
            return (
              <p key={i} className={cn('text-sm leading-relaxed', l.tipo === 'item-ok' && 'pl-3 text-fg before:mr-2 before:text-accent before:content-["▸"]', l.tipo === 'item-falta' && 'pl-3 text-fg before:mr-2 before:text-warn before:content-["▸"]', l.tipo === 'fala' && 'text-fg')}>
                {texto}
                {i === linha && !fim && <span className="ml-0.5 inline-block w-2 animate-pulse bg-accent">&nbsp;</span>}
              </p>
            );
          })}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          {!fim ? (
            <Button onClick={pular}>
              <FastForward size={14} /> Mostrar tudo
            </Button>
          ) : passou ? (
            <Button variant="primary" onClick={irProQuadro}>
              <PenLine size={14} /> Voltar pro quadro
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => {
                onRever(s);
                irProQuadro();
              }}
            >
              <MessageCircleQuestion size={14} /> Rever com o professor
            </Button>
          )}
          {fim && (
            <Button onClick={fechar} className="ml-auto">
              Ver o resultado aqui
            </Button>
          )}
        </footer>
      </div>
    </div>
  );
}
