import { useMemo, useState } from 'react';
import { BookOpenCheck, Check, ClipboardPaste, RotateCcw, Send, Sparkles } from 'lucide-react';
import { Pensando } from '../../components/Pensando';
import { Badge, Button, ErrorNote, Textarea } from '../../components/ui';
import type { Topic } from '../../domain/types';
import { useAI } from '../../hooks/useAI';
import { cn } from '../../lib/utils';
import { corrigirLeitura, gerarEnunciado, responderDuvida } from '../../services/ai/leitura';
import type { TopicContext } from '../../services/ai/professor';
import { useIALigada } from '../../store/conexoes';
import { treinar } from '../../store/musculos';
import { APROVA, NIVEIS, nivelAtual, useTreinoLeitura, type Campo, type Veredito } from '../../store/treinoLeitura';

// "O que essa questão pede?": treino de interpretação de enunciado (Hugo, 24/11/2026).
// Ele não resolve nada. Lê e diz: o que pede, o que dá, a palavra que manda.

const CAMPOS: { id: Campo; titulo: string; ajuda: string }[] = [
  { id: 'pede', titulo: '🎯 O que a questão PEDE?', ajuda: 'Com as suas palavras: no fim, o que eu tenho que entregar?' },
  { id: 'da', titulo: '📦 O que ela me DÁ?', ajuda: 'Os dados que servem (e repare se algum está ali só pra confundir).' },
  { id: 'comando', titulo: '⚠️ Qual palavra MANDA?', ajuda: 'A palavra que muda tudo: "exceto", "no mínimo", "aproximadamente", "justifique"...' },
];

const SEM_IA = ['Sublinhei a pergunta de verdade (geralmente a última frase)?', 'Separei os números que servem dos que estão só enfeitando?', 'Achei a palavra que manda (exceto, no mínimo, justifique, incorreta)?', 'Sei dizer em UMA frase o que tenho que entregar, sem fazer conta?'];

const COR: Record<Veredito, string> = { certo: 'var(--color-accent)', quase: 'var(--color-warn)', errado: 'var(--color-warn)' };
const ROTULO: Record<Veredito, string> = { certo: '✅ certo', quase: '🟡 quase', errado: '↻ releia' };

/** Grifa no enunciado as palavras que mandam (depois da correção). */
function Grifado({ texto, palavras }: { texto: string; palavras: string[] }) {
  const partes = useMemo(() => {
    if (!palavras.length) return [texto];
    const re = new RegExp(`(${palavras.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    return texto.split(re);
  }, [texto, palavras]);
  const set = new Set(palavras.map((p) => p.toLowerCase()));
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">
      {partes.map((p, i) =>
        set.has(p.toLowerCase()) ? (
          <mark key={i} className="rounded bg-accent/25 px-0.5 font-bold text-fg">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </p>
  );
}

export function TreinoLeitura({ topic, ctx }: { topic: Topic; ctx?: TopicContext }) {
  const aiOn = useIALigada();
  const { run, loading, error } = useAI();
  const rodadas = useTreinoLeitura((s) => s.rodadas);
  const atual = useTreinoLeitura((s) => s.atual);
  const nivel = nivelAtual(rodadas);
  const [colando, setColando] = useState(false);
  const [colada, setColada] = useState('');
  const [marcados, setMarcados] = useState<number[]>([]);
  const st = useTreinoLeitura.getState;

  const trazer = () =>
    ctx &&
    run(async (signal) => {
      const enunciado = await gerarEnunciado(ctx, nivel, signal);
      st().comecar({ topicId: topic.id, enunciado, origem: 'professor', nivel });
    });

  const usarMinha = () => {
    if (colada.trim().length < 15) return;
    st().comecar({ topicId: topic.id, enunciado: colada.trim().slice(0, 2500), origem: 'minha', nivel });
    setColada('');
    setColando(false);
    setMarcados([]);
  };

  const conferir = () =>
    atual &&
    run(async (signal) => {
      const c = await corrigirLeitura(atual.enunciado, atual.respostas, atual.tentativas, signal);
      st().corrigida(c);
      if (c.nota >= APROVA) {
        st().fechar();
        treinar('raciocinio');
      }
    });

  const preenchido = atual && (['pede', 'da', 'comando'] as Campo[]).every((c) => atual.respostas[c].trim().length >= 2);
  const c = atual?.correcao;
  const mostrarModelo = !!c && (atual.tentativas >= 2 || c.nota >= APROVA || atual.fechada);
  const ult = rodadas.slice(-5);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
        <Badge>enunciado {NIVEIS[nivel].nome}</Badge>
        {ult.length > 0 && (
          <span className="flex items-center gap-1" title="Suas últimas leituras (nota)">
            últimas:
            {ult.map((r, i) => (
              <span key={i} className={cn('rounded px-1 font-mono', r.nota >= APROVA ? 'bg-accent/15 text-accent' : 'bg-warn/15 text-warn')}>
                {r.nota}
              </span>
            ))}
          </span>
        )}
        <span>3 leituras boas seguidas aumentam o enunciado.</span>
      </div>

      {!atual || atual.fechada ? (
        <div className="space-y-2">
          {atual?.fechada && atual.correcao && (
            <div className="rounded border border-accent/50 bg-accent/5 p-2 text-sm">
              <p className="font-bold text-accent">📖 Leitura {atual.correcao.nota}/100. Isso é treino de verdade: ler antes de fazer.</p>
              <ModeloDoProfessor modelo={atual.correcao.modelo} />
            </div>
          )}
          <p className="text-xs text-muted">Aqui você NÃO resolve nada. Só lê e diz o que a questão quer. É o músculo que faz qualquer matéria abrir.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={trazer} disabled={!aiOn || !ctx || loading}>
              <Sparkles size={14} /> Professor traz uma questão
            </Button>
            <Button onClick={() => setColando((v) => !v)}>
              <ClipboardPaste size={14} /> Colar uma questão minha
            </Button>
          </div>
          {!aiOn && <p className="text-[11px] text-muted">Sem IA ligada: cole uma questão da sua lista ou prova e confira com o checklist.</p>}
          {colando && (
            <div className="space-y-2">
              <Textarea rows={5} value={colada} onChange={(e) => setColada(e.target.value)} placeholder="Cole aqui o enunciado de uma questão (da lista, da prova antiga, do livro)..." />
              <Button variant="primary" onClick={usarMinha} disabled={colada.trim().length < 15}>
                Treinar com esta
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded border border-line bg-panel-2 p-3">
            <p className="fonte-titulo mb-1 text-[10px] uppercase tracking-[0.25em] text-muted">{atual.origem === 'minha' ? 'Sua questão' : `Questão do professor · ${NIVEIS[atual.nivel]?.nome ?? ''}`}</p>
            <Grifado texto={atual.enunciado} palavras={c?.palavrasChave ?? []} />
          </div>

          {CAMPOS.map((f) => {
            const v = c?.campos[f.id];
            return (
              <label key={f.id} className="block space-y-1">
                <span className="flex items-center gap-2 text-sm font-bold text-fg">
                  {f.titulo}
                  {v && (
                    <span className="text-[11px] font-bold" style={{ color: COR[v.veredito] }}>
                      {ROTULO[v.veredito]}
                    </span>
                  )}
                </span>
                <span className="block text-[11px] text-muted">{f.ajuda}</span>
                <Textarea rows={2} value={atual.respostas[f.id]} onChange={(e) => st().escrever(f.id, e.target.value)} />
                {v?.dica && v.veredito !== 'certo' && <span className="block text-xs text-warn">→ {v.dica}</span>}
              </label>
            );
          })}

          {/* Dúvida no meio do treino: vai pro professor e volta num balão (Hugo, 24/11/2026: "vai pro limbo?"). */}
          {aiOn && <CampoDuvida enunciado={atual.enunciado} respostas={atual.respostas} />}

          {c && (
            <div className="rounded border border-line p-2 text-sm">
              <p>
                <b className={c.nota >= APROVA ? 'text-accent' : 'text-warn'}>Leitura {c.nota}/100.</b> {c.fala}
              </p>
              {c.tropeco !== 'nenhum' && <p className="mt-1 text-xs text-muted">Tropeço de {c.tropeco === 'leitura' ? '📖 LEITURA: estava escrito, faltou ver' : '🧠 CONTEÚDO: você leu certo, faltou a matéria pra saber o que fazer'}.</p>}
              {c.duvida && (
                <div className="mt-2 border-t border-line pt-2">
                  <BalaoAscii texto={c.duvida} />
                </div>
              )}
              {mostrarModelo && <ModeloDoProfessor modelo={c.modelo} />}
            </div>
          )}

          {!aiOn && (
            <div className="space-y-1 rounded border border-line p-2">
              <p className="text-xs font-bold text-fg">Confira sozinho:</p>
              {SEM_IA.map((item, i) => (
                <label key={i} className="flex items-start gap-2 text-xs text-muted">
                  <input type="checkbox" checked={marcados.includes(i)} onChange={() => setMarcados((m) => (m.includes(i) ? m.filter((x) => x !== i) : [...m, i]))} />
                  {item}
                </label>
              ))}
            </div>
          )}

          {loading && <Pensando texto="Professor lendo a sua leitura" />}
          <ErrorNote error={error} />
          <div className="flex flex-wrap gap-2">
            {aiOn ? (
              <Button variant="primary" onClick={conferir} disabled={!preenchido || loading}>
                <BookOpenCheck size={14} /> {atual.tentativas ? 'Conferir de novo' : 'Conferir minha leitura'}
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={marcados.length < SEM_IA.length}
                onClick={() => {
                  st().descartar();
                  setMarcados([]);
                  treinar('raciocinio');
                }}
              >
                <Check size={14} /> Li direito
              </Button>
            )}
            {c && c.nota < APROVA && (
              <Button onClick={() => st().fechar()}>
                <RotateCcw size={14} /> Fechar e pegar outra
              </Button>
            )}
            <Button onClick={() => st().descartar()}>Descartar</Button>
          </div>
        </div>
      )}
      {loading && !atual && <Pensando texto="Professor escrevendo a questão" />}
      {!atual && <ErrorNote error={error} />}
    </div>
  );
}

/** Balão de fala em ASCII: a resposta do professor pra uma dúvida no meio do treino. */
function BalaoAscii({ pergunta, texto }: { pergunta?: string; texto?: string }) {
  return (
    <div className="font-mono text-xs leading-relaxed">
      {pergunta && (
        <p className="text-muted">
          <span className="text-accent">{'>'}</span> {pergunta}
        </p>
      )}
      <p className="select-none text-accent" aria-hidden>
        ╭─[ Prof. A.Ilson ]──────
      </p>
      <div className="flex gap-2">
        <span className="select-none text-accent" aria-hidden>
          │
        </span>
        {texto ? <p className="min-w-0 flex-1 whitespace-pre-wrap text-fg">{texto}</p> : <Pensando texto="pensando" />}
      </div>
      <p className="select-none text-accent" aria-hidden>
        ╰──▸
      </p>
    </div>
  );
}

/** Campo de dúvida: pergunta o que quiser no meio do treino (vocabulário, "o que é distrator?"). */
function CampoDuvida({ enunciado, respostas }: { enunciado: string; respostas: Record<Campo, string> }) {
  const { run, loading, error } = useAI();
  const duvidas = useTreinoLeitura((s) => s.atual?.duvidas ?? SEM_DUVIDAS);
  const [p, setP] = useState('');
  const enviar = () => {
    const pergunta = p.trim();
    if (!pergunta || loading) return;
    const antes = useTreinoLeitura.getState().atual?.duvidas ?? [];
    useTreinoLeitura.getState().perguntar(pergunta);
    setP('');
    void run(async (signal) => {
      const r = await responderDuvida(enunciado, respostas, pergunta, antes, signal);
      useTreinoLeitura.getState().responder(r);
    });
  };
  return (
    <div className="space-y-2 rounded border border-dashed border-line p-2">
      {duvidas.map((d, i) => (
        <BalaoAscii key={i} pergunta={d.p} texto={d.r ?? (loading && i === duvidas.length - 1 ? undefined : '(sem resposta: pergunte de novo)')} />
      ))}
      <ErrorNote error={error} />
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
        <span className="self-center font-mono text-accent" aria-hidden>
          {'>'}
        </span>
        <input
          value={p}
          onChange={(e) => setP(e.target.value)}
          placeholder="Dúvida? (ex.: o que é distrator?)"
          className="min-w-0 flex-1 rounded border border-line bg-panel-2 px-2 py-1.5 font-mono text-xs text-fg placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <Button type="submit" disabled={!p.trim() || loading}>
          <Send size={13} /> Perguntar
        </Button>
      </form>
    </div>
  );
}

const SEM_DUVIDAS: { p: string; r?: string }[] = [];

function ModeloDoProfessor({ modelo }: { modelo: Record<Campo, string> }) {
  if (!modelo.pede && !modelo.da && !modelo.comando) return null;
  return (
    <div className="mt-2 grid gap-1 border-t border-line pt-2 text-xs">
      <p className="font-bold text-muted">Como o professor leu:</p>
      {CAMPOS.map((f) => (
        <p key={f.id}>
          <span className="text-muted">{f.titulo.split(' ')[0]}</span> {modelo[f.id]}
        </p>
      ))}
    </div>
  );
}
