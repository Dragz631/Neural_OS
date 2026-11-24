import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, BookPlus, LocateFixed, MessageCircle, NotebookPen, PanelRight, PanelRightClose, PictureInPicture2, Send, Shapes, Trash2, X } from 'lucide-react';
import { guardarNasAnotacoes, porNaAula } from '../../store/aulaJunto';
import { treinar } from '../../store/musculos';
import { desistir, NOME_DEGRAU, novaEscada, pedeResposta, podeLiberar, subir, TENTATIVAS_PRA_LIBERAR, type Escada } from '../../domain/ajuda';
import type { Topic } from '../../domain/types';
import { useStudy } from '../../store/study';
import { toast } from '../../store/toast';
import { useAI } from '../../hooks/useAI';
import { useLarguraTela } from '../../hooks/useLarguraTela';
import { cn } from '../../lib/utils';
import { perguntarAoProfessor } from '../../services/ai/chatProfessor';
import type { TopicContext } from '../../services/ai/professor';
import { useAprendiz } from '../../store/aprendiz';
import { useIALigada } from '../../store/conexoes';
import { useRascunhos, type MensagemChat } from '../../store/rascunhos';
import { useSelecaoQuadro } from '../../store/selecaoQuadro';
import { useBoards } from '../lousa/boardsStore';
import { Pensando } from '../../components/Pensando';
import { Orbe } from '../../components/Orbe';
import { useGavetaBase } from '../../store/gavetaBase';
import { useCartas, type OrigemTravei } from '../../store/cartas';
import { guardarCartaNaLousa } from '../lousa/traveiParaLousa';
import { CartasTravei } from './CartasTravei';
import { LIMITES, useDivisao } from '../../store/divisao';
import { Divisor } from '../../components/Divisor';
import { NaColunaLateral } from '../../components/ColunaLateral';

// Mini chat do professor, ao lado do quadro: pra ajustes rápidos ("mais fácil",
// "desenha isso"), não pra aula inteira. Selecionar uma parte do quadro diz ao
// professor de QUAL parte você está falando.
// Tela dividida (Hugo, 24/11/2026: "parece que a janela não faz parte do site"): no PC e
// no tablet o chat é uma COLUNA encaixada à direita, com divisor de arrastar, que empurra
// a aula em vez de ficar por cima. No tablet em pé a coluna espremia a aula, então lá o
// chat encaixa EMBAIXO (a página ganha espaço no fim, nada fica escondido atrás dele).
// No celular é uma coisa por vez: a folha do chat ocupa a tela e "Ver a aula" volta num
// toque (o chat fica guardado).

const ATALHOS: { tipo: string; rotulo: string; pedido: string }[] = [
  { tipo: 'mais-facil', rotulo: 'Mais fácil', pedido: 'Explica essa parte de um jeito mais fácil, como se eu nunca tivesse visto.' },
  { tipo: 'desenho', rotulo: 'Desenha isso', pedido: 'Desenha isso pra mim, com o diagrama que mais ajuda a enxergar.' },
  { tipo: 'exemplo', rotulo: 'Um exemplo', pedido: 'Me dá um exemplo concreto do dia a dia.' },
  { tipo: 'analogia', rotulo: 'Analogia + emoji', pedido: 'Explica com uma analogia do dia a dia, peça com peça, com emojis e uma tabela ou setas pra eu enxergar.' },
  { tipo: 'resumo', rotulo: 'Resume em 1 frase', pedido: 'Resume em uma frase só.' },
  { tipo: 'discordo', rotulo: 'Discordo', pedido: 'Discordo disso. Me convence com um argumento ou um exemplo, ou admite se estiver errado.' },
];

/** O pedido do aluno que gerou a resposta `i` do professor (pro bloco "Montado junto"). */
const pedidoAntes = (msgs: MensagemChat[], i: number) => {
  for (let k = i - 1; k >= 0; k--) if (msgs[k].de === 'aluno') return msgs[k].texto.slice(0, 120);
  return 'pergunta ao professor';
};

/** Título do desenho no quadro: o nome do 1º bloco (ex.: "Dois dados: soma 7"), não a fala do chat. */
const tituloDoDesenho = (m: MensagemChat) => (m.cena?.elementos.find((e) => e.tipo !== 'nota' && e.tipo !== 'texto')?.texto ?? m.cena?.elementos[0]?.texto ?? m.texto).slice(0, 60);

/** Sem seleção: o mesmo array sempre (seletor do zustand não pode criar array novo). */
const SEM_IDS: string[] = [];

export function ChatProfessor({ topic, ctx }: { topic: Topic; ctx?: TopicContext }) {
  const aberto = useDivisao((s) => s.chatAberto);
  const largura = useDivisao((s) => s.chatLargura);
  const mudar = useDivisao((s) => s.mudar);
  const msgs = useRascunhos((s) => s.chat[topic.id]) ?? [];
  const larguraTela = useLarguraTela();
  const celular = larguraTela < 768;
  // Solto = janela que se arrasta por cima da aula (opção; o padrão é a coluna encaixada). No celular não.
  const solto = useDivisao((s) => s.flutuante) && !celular;
  const flutX = useDivisao((s) => s.flutX);
  const flutY = useDivisao((s) => s.flutY);
  const flutAltura = useDivisao((s) => s.flutAltura);
  const embaixo = !celular && !solto && larguraTela < 1024;
  const aiOn = useIALigada();
  const { run, loading, error } = useAI();
  const [texto, setTexto] = useState('');
  const quadroId = useBoards((s) => s.boards.find((b) => b.quadroDe === topic.id)?.id);
  const selecao = useSelecaoQuadro((s) => (s.boardId && s.boardId === quadroId ? s.texto : ''));
  const selecaoIds = useSelecaoQuadro((s) => (s.boardId && s.boardId === quadroId ? s.ids : SEM_IDS));
  const [usarSelecao, setUsarSelecao] = useState(true);
  const rolagem = useRef<HTMLDivElement>(null);
  const caixa = useRef<HTMLElement>(null);
  /** Texto selecionado na hora de apertar "Travei aqui" (o clique pode apagar a seleção). */
  const selecionadoAntes = useRef<{ texto: string; noChat: boolean } | null>(null);
  const larguraAntes = useRef(largura);
  /** Arrastando a janela solta pelo cabeçalho: onde o ponteiro pegou e onde a janela estava. */
  const arrasto = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const [posArrasto, setPosArrasto] = useState<{ x: number; y: number } | null>(null);

  // Janela solta: o tamanho que a pessoa puxou no canto fica guardado.
  useEffect(() => {
    const el = caixa.current;
    if (!solto || !aberto || !el) return;
    const obs = new ResizeObserver(() => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      const d = useDivisao.getState();
      if (Math.abs(w - d.chatLargura) > 2 || Math.abs(h - d.flutAltura) > 2) d.mudar({ chatLargura: w, flutAltura: h });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [solto, aberto]);

  useEffect(() => {
    setUsarSelecao(true);
  }, [selecao]);
  // Desce até a última mensagem rolando SÓ a caixa do chat (scrollIntoView rolaria a página junto).
  // Tablet: com o chat embaixo, a página ganha esse espaço no fim (dá pra rolar até o último botão).
  useEffect(() => {
    if (!aberto || !embaixo) return;
    document.documentElement.classList.add('chat-embaixo');
    return () => document.documentElement.classList.remove('chat-embaixo');
  }, [aberto, embaixo]);
  useEffect(() => {
    const el = rolagem.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, loading, aberto]);

  // "Ajustes nesta aula": pedidos feitos depois que a aula atual foi escrita.
  const desde = topic.lesson ? new Date(topic.lesson.generatedAt).getTime() : 0;
  const ajustesAula = msgs.filter((m) => m.de === 'aluno' && new Date(m.em).getTime() >= desde).length;

  // Escada de ajuda: pediu a resposta de um exercício? O professor faz pensar antes (domain/ajuda.ts).
  const escada = useRascunhos((s) => s.escada[topic.id]);
  const sessoes = useStudy((s) => s.sessions);
  // Travado de verdade: as 2 últimas provas deste tópico abaixo de 50. Aí a resposta pode vir antes.
  const travado = useMemo(() => {
    const provas = sessoes.filter((s) => s.topicId === topic.id && (s.kind === 'explicacao' || s.kind === 'revisao') && s.score !== undefined).slice(-2);
    return provas.length === 2 && provas.every((s) => (s.score ?? 0) < 50);
  }, [sessoes, topic.id]);

  const enviar = (pedido: string, tipo = 'pergunta', sobreFixo?: string) => {
    const p = pedido.trim();
    if (!p || loading || !ctx) return;
    const sobre = sobreFixo ?? (usarSelecao && selecao ? selecao : undefined);
    const sobreIds = !sobreFixo && usarSelecao && selecao && selecaoIds.length ? [...selecaoIds] : undefined;
    const historico = msgs;
    const atual = useRascunhos.getState().escada[topic.id];
    // Pergunta livre: continua a escada (cada resposta dele é uma tentativa) ou começa uma se pediu a resposta.
    let esc: Escada | undefined = atual;
    if (tipo === 'desisti' && atual) esc = desistir(atual, travado);
    else if (tipo === 'pergunta') esc = atual ? subir(atual, p, travado) : pedeResposta(p) ? novaEscada(p) : undefined;
    useRascunhos.getState().guardarEscada(topic.id, esc);
    const eu: MensagemChat = { de: 'aluno', texto: p, sobre, sobreIds, em: new Date().toISOString() };
    useRascunhos.getState().falarNoChat(topic.id, eu);
    useAprendiz.getState().registrarAjuste(tipo);
    // Discordar = julgamento; responder na escada com o que acha (tentativa) = raciocínio.
    if (tipo === 'discordo') treinar('julgamento');
    else if (tipo === 'pergunta' && atual) treinar('raciocinio');
    setTexto('');
    void run(async (signal) => {
      // A escada só vale pra pergunta de exercício. Pedido de ajuste ("mais fácil", "rever o que faltou")
      // é sobre entender o conceito: não mistura com a conta que estava na escada.
      const naEscada = tipo === 'pergunta' || tipo === 'desisti' ? esc : undefined;
      const r = await perguntarAoProfessor({ ctx, aula: topic.lesson, sobre, historico: naEscada ? historico : historico.slice(-2), pergunta: p, escada: naEscada }, signal);
      // Com desenho novo e a pergunta era sobre uma parte do quadro: dá pra TROCAR aquela parte por este.
      useRascunhos.getState().falarNoChat(topic.id, { de: 'prof', texto: r.texto, cena: r.cena, sobreIds: r.cena ? sobreIds : undefined, em: new Date().toISOString() });
      // Entregou a resposta explicada (degrau 5): a escada acaba, e o próximo é o exercício parecido dele.
      if (esc?.degrau === 5) useRascunhos.getState().guardarEscada(topic.id, undefined);
    });
  };

  // "Travei aqui": o pedaço apontado vira uma carta com mini lousa, presa ao chat, e vai pra Lousa.
  const travei = () => {
    if (!ctx) return;
    const sel = selecionadoAntes.current;
    selecionadoAntes.current = null;
    const ultimaFala = [...msgs].reverse().find((m) => m.de === 'prof')?.texto;
    let trecho = '';
    let origem: OrigemTravei = 'texto';
    if (usarSelecao && selecao) [trecho, origem] = [selecao, 'quadro'];
    else if (sel?.texto) [trecho, origem] = [sel.texto, sel.noChat ? 'chat' : 'texto'];
    else if (ultimaFala) [trecho, origem] = [ultimaFala, 'chat'];
    if (!trecho.trim()) {
      toast({ title: 'Aponta onde travou', description: 'Seleciona o pedaço (no quadro ou no texto da aula) e aperta "Travei aqui" de novo.' });
      return;
    }
    trecho = trecho.trim().slice(0, 600);
    const id = useCartas.getState().criar({ topicId: topic.id, topico: topic.title, materia: ctx.subject?.name, origem, trecho });
    useAprendiz.getState().registrarAjuste('travei');
    void (async () => {
      try {
        const r = await perguntarAoProfessor({
          ctx,
          aula: topic.lesson,
          sobre: trecho,
          historico: [],
          pergunta: 'Travei aqui. Desenha e explica SÓ este pedaço, do zero, com um exemplo concreto, em no máximo 3 frases curtas. Não explique o resto da aula. Termine com UMA pergunta curta pra eu pensar (sem a resposta).',
        });
        useCartas.getState().atualizar(id, { texto: r.texto, cena: r.cena });
        const carta = useCartas.getState().cartas.find((c) => c.id === id);
        if (carta) {
          await guardarCartaNaLousa(carta);
          useCartas.getState().atualizar(id, { naLousa: true });
        }
      } catch (e) {
        useCartas.getState().atualizar(id, { erro: `Não deu pra explicar agora: ${e instanceof Error ? e.message : 'erro'}. Tenta de novo.` });
      }
    })();
  };

  /** Copiar a resposta do professor: tudo bem, mas anotar com as suas palavras fixa mais. */
  const aoCopiar = () => toast({ title: 'Anota com as suas palavras', description: 'Copiar e colar não fixa. Escreva nas suas anotações do seu jeito: é isso que faz lembrar depois.' });

  // Pedido que veio de fora (o 😕 do termômetro): abre o chat e manda, sobre aquela parte.
  const pedidoFora = useRascunhos((s) => (s.pedidoChat?.topicId === topic.id ? s.pedidoChat : undefined));
  // Um pedido só sai uma vez (em desenvolvimento o React roda o efeito duas vezes).
  const jaEnviado = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!pedidoFora || loading || !ctx || !aiOn || jaEnviado.current === pedidoFora.chave) return;
    jaEnviado.current = pedidoFora.chave;
    useRascunhos.getState().limparPedidoChat();
    mudar({ chatAberto: true });
    enviar(pedidoFora.pedido, pedidoFora.tipo, pedidoFora.sobre);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage a um pedido novo (ou ao fim do anterior)
  }, [pedidoFora?.chave, loading, ctx, aiOn]);

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => mudar({ chatAberto: true })}
        data-tour="chat"
        className="btn fixed bottom-[calc(var(--barra-abas)+1rem)] right-4 z-40 flex min-h-11 items-center gap-2 rounded-full border border-accent bg-panel px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-accent shadow-lg hover:bg-accent/10"
        title="Abre o chat ao lado da aula (a tela se divide): mais fácil, desenha isso, um exemplo..."
      >
        <MessageCircle size={16} /> Perguntar ao professor
      </button>
    );
  }

  const [minL, maxL] = LIMITES.chat;
  // A coluna nunca come mais que 40% da tela: a aula continua sendo o principal.
  const maxTela = Math.max(minL, Math.min(maxL, Math.round(larguraTela * 0.4)));
  const larguraVisivel = Math.min(largura, maxTela);

  // Onde a janela solta fica: a posição guardada (ou canto de baixo à direita), sempre dentro da tela.
  const larguraSolta = Math.min(largura, larguraTela - 16);
  const alturaSolta = Math.min(flutAltura, window.innerHeight - 72);
  const prenderX = (x: number) => Math.max(8, Math.min(larguraTela - larguraSolta - 8, x));
  const prenderY = (y: number) => Math.max(56, Math.min(window.innerHeight - 60, y));
  const xSolto = posArrasto?.x ?? prenderX(flutX < 0 ? larguraTela - larguraSolta - 16 : flutX);
  const ySolto = posArrasto?.y ?? prenderY(flutY < 0 ? window.innerHeight - alturaSolta - 16 : flutY);
  const pegar = (e: React.PointerEvent) => {
    if (!solto || (e.target as HTMLElement).closest('button')) return;
    arrasto.current = { px: e.clientX, py: e.clientY, x: xSolto, y: ySolto };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const arrastar = (e: React.PointerEvent) => {
    const a = arrasto.current;
    if (a) setPosArrasto({ x: prenderX(a.x + e.clientX - a.px), y: prenderY(a.y + e.clientY - a.py) });
  };
  const soltar = () => {
    if (!arrasto.current) return;
    arrasto.current = null;
    if (posArrasto) mudar({ flutX: posArrasto.x, flutY: posArrasto.y });
    setPosArrasto(null);
  };

  const caixaChat = (
    <aside
      ref={caixa}
      className={cn(
        'flex flex-col bg-panel',
        solto
          ? 'fixed z-40 resize overflow-hidden rounded-lg border border-accent/60 shadow-2xl'
          : celular
          ? 'folha-sobe fixed inset-x-0 bottom-0 z-50 rounded-t-xl border-t border-accent/50 shadow-2xl'
          : embaixo
            ? 'folha-sobe fixed inset-x-0 bottom-0 z-30 h-[var(--chat-embaixo)] border-t-2 border-accent/50'
            : 'coluna-encaixada z-30 shrink-0 border-l border-accent/40',
      )}
      style={
        solto
          ? { left: xSolto, top: ySolto, width: larguraSolta, height: alturaSolta, minWidth: LIMITES.chat[0], minHeight: LIMITES.altura[0] }
          : celular
            ? { top: 'calc(var(--topo-seguro) + 0.75rem)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }
            : embaixo
              ? undefined
              : { width: larguraVisivel }
      }
      aria-label="Chat com o professor"
    >
      <header
        className={cn('flex items-center gap-2 border-b border-line px-3 py-2', solto && 'cursor-move touch-none select-none')}
        onPointerDown={pegar}
        onPointerMove={arrastar}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        title={solto ? 'Arraste por aqui pra mudar o chat de lugar' : undefined}
      >
        <Orbe estado={loading ? 'thinking' : 'idle'} tamanho={28} />
        <div className="min-w-0 flex-1">
          <p className="fonte-titulo truncate text-[10px] uppercase tracking-[0.2em] text-accent">Prof. A.Ilson</p>
          <p className="text-[10px] text-muted">{ajustesAula ? `${ajustesAula} ajuste${ajustesAula > 1 ? 's' : ''} nesta aula` : 'ajustes rápidos da aula'}</p>
        </div>
        {msgs.length > 0 && (
          <button type="button" onClick={() => confirm('Apagar a conversa deste tópico?') && useRascunhos.getState().limparChat(topic.id)} className="toque-icone rounded text-muted hover:text-danger" title="Apagar a conversa">
            <Trash2 size={14} />
          </button>
        )}
        {!celular && (
          <button
            type="button"
            onClick={() => mudar({ flutuante: !solto })}
            className="toque-icone rounded text-muted hover:text-accent"
            title={solto ? 'Encaixar o chat como coluna ao lado da aula' : 'Soltar o chat numa janela que você arrasta (fica por cima da aula)'}
            aria-label={solto ? 'Encaixar o chat' : 'Soltar o chat'}
          >
            {solto ? <PanelRight size={15} /> : <PictureInPicture2 size={15} />}
          </button>
        )}
        {celular ? (
          // Celular: uma coisa por vez. Volta pra aula num toque; a conversa fica onde estava.
          <button type="button" onClick={() => mudar({ chatAberto: false })} className="flex min-h-11 items-center gap-1.5 rounded border border-accent/60 px-3 text-[11px] font-bold uppercase tracking-wider text-accent" title="Volta pra aula (o chat fica guardado)">
            <BookOpen size={14} /> Ver a aula
          </button>
        ) : (
          <button type="button" onClick={() => mudar({ chatAberto: false })} className="toque-icone rounded text-muted hover:text-fg" title="Fechar o chat (a aula volta a ocupar a tela toda)">
            <PanelRightClose size={15} />
          </button>
        )}
      </header>

      <CartasTravei topicId={topic.id} />

      <div ref={rolagem} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 text-sm">
        {msgs.length === 0 && (
          <p className="text-xs leading-relaxed text-muted">
            Travou numa parte? <b className="text-fg">Selecione ela no quadro</b> e aperte um botão aqui embaixo, ou escreva. É pra ajuste rápido: o professor responde curto e, se ajudar, desenha.
          </p>
        )}
        {msgs.map((m, i) => (
          <div key={i} onCopy={m.de === 'prof' ? aoCopiar : undefined} className={cn('max-w-[92%] rounded px-2.5 py-1.5', m.de === 'aluno' ? 'ml-auto bg-accent/15 text-fg' : 'bg-panel-2 text-fg', m.noQuadro && 'border-l-2 border-accent')}>
            {m.sobre && <p className="mb-1 line-clamp-2 border-l-2 border-accent/60 pl-1.5 text-[10px] text-muted">sobre: {m.sobre}</p>}
            <p className="whitespace-pre-wrap leading-snug">{m.texto}</p>
            {/* O desenho desta resposta já foi pro quadro: aponta onde, em vez de pôr de novo (Hugo, 24/11/2026). */}
            {m.cena && m.noQuadro && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent">📌 Está no quadro</span>
                <button
                  type="button"
                  onClick={() => {
                    if (!quadroId) return;
                    useSelecaoQuadro.getState().mostrar(quadroId, m.noQuadro!, () => {
                      useRascunhos.getState().marcarNoQuadro(topic.id, m.em, undefined);
                      toast({ title: 'Esse desenho saiu do quadro', description: 'Ele foi apagado. Dá pra pôr de novo pelo botão da mensagem.' });
                    });
                    if (celular) mudar({ chatAberto: false });
                  }}
                  className="flex items-center gap-1 rounded border border-accent bg-accent/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-accent hover:bg-accent/20"
                  title="Leva o quadro até este desenho e deixa ele selecionado"
                >
                  <LocateFixed size={12} /> Mostrar no quadro
                </button>
              </div>
            )}
            {m.cena && !m.noQuadro && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {m.de === 'prof' && !!m.sobreIds?.length && (
                  <button
                    type="button"
                    onClick={() => useRascunhos.getState().porNoQuadro(topic.id, tituloDoDesenho(m), m.cena!, m.sobreIds, m.de === 'prof' ? m.em : undefined)}
                    className="flex items-center gap-1 rounded border border-accent bg-accent/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-accent hover:bg-accent/20"
                    title="Apaga a parte que você tinha selecionado e põe este desenho no lugar (Ctrl+Z no quadro desfaz)"
                  >
                    <Shapes size={12} /> Trocar o desenho de antes
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => useRascunhos.getState().porNoQuadro(topic.id, tituloDoDesenho(m), m.cena!, undefined, m.de === 'prof' ? m.em : undefined)}
                  className="flex items-center gap-1 rounded border border-accent/60 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-accent hover:bg-accent/10"
                >
                  <Shapes size={12} /> {m.sobreIds?.length ? 'Pôr ao lado' : 'Pôr no quadro'} ({m.cena.elementos.length} {m.cena.elementos.length === 1 ? 'desenho' : 'peças'})
                </button>
              </div>
            )}
            {m.de === 'prof' && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                <button
                  type="button"
                  disabled={!topic.lesson || topic.lesson.extras?.some((e) => e.em === m.em)}
                  onClick={() => porNaAula(topic.id, { de: pedidoAntes(msgs, i), texto: m.texto, cena: m.cena, em: m.em })}
                  className="flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[10px] text-muted hover:border-accent hover:text-accent disabled:opacity-40"
                  title={topic.lesson ? 'Esta resposta vira um pedaço da aula (embaixo do quadro)' : 'Gere a aula primeiro'}
                >
                  <BookPlus size={11} /> {topic.lesson?.extras?.some((e) => e.em === m.em) ? 'Já está na aula' : 'Pôr na aula'}
                </button>
                <button
                  type="button"
                  onClick={() => guardarNasAnotacoes(topic.id, m.texto, true)}
                  className="flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[10px] text-muted hover:border-accent hover:text-accent"
                  title="Vai pras anotações citado, pra você completar com as suas palavras"
                >
                  <NotebookPen size={11} /> Guardar nas anotações
                </button>
              </div>
            )}
          </div>
        ))}
        {loading && <Pensando texto="o professor está pensando" />}
        {error && <p className="text-xs text-warn">{error}</p>}
      </div>

      <div className="space-y-2 border-t border-line p-2">
        {escada && (
          <div className="rounded border border-info/50 bg-info/5 p-2 text-[10px] leading-snug">
            <div className="flex items-center gap-1.5">
              <span className="font-bold uppercase tracking-widest text-info">Escada de ajuda {escada.degrau}/5</span>
              <span className="text-muted">· {NOME_DEGRAU[escada.degrau]}</span>
              <button type="button" onClick={() => useRascunhos.getState().guardarEscada(topic.id, undefined)} className="ml-auto text-muted hover:text-fg" title="Resolvi / encerrar a escada">
                <X size={11} />
              </button>
            </div>
            <p className="mt-1 text-muted">
              {podeLiberar(escada, travado)
                ? 'Você já tentou de verdade: se travou, pode pedir a resposta explicada.'
                : `Responda com o que você acha (mesmo errado): ${escada.tentativas}/${TENTATIVAS_PRA_LIBERAR} tentativas pra liberar a resposta.`}
            </p>
            {escada.degrau < 5 && (
              <button
                type="button"
                disabled={!aiOn || loading}
                onClick={() => enviar(podeLiberar(escada, travado) ? 'Tentei e travei. Me mostra a resolução explicada.' : 'Travei. Me dá mais uma ajuda, sem a resposta.', 'desisti')}
                className="mt-1.5 rounded border border-info/60 px-2 py-0.5 font-bold uppercase tracking-wider text-info hover:bg-info/10 disabled:opacity-50"
              >
                {podeLiberar(escada, travado) ? 'Desisti, me mostra' : 'Me ajuda mais um pouco'}
              </button>
            )}
          </div>
        )}
        {selecao && (
          <label className="flex items-start gap-1.5 text-[10px] text-muted">
            <input type="checkbox" checked={usarSelecao} onChange={(e) => setUsarSelecao(e.target.checked)} className="mt-0.5" />
            <span className="line-clamp-2">
              Sobre a parte selecionada: <span className="text-fg">{selecao}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                guardarNasAnotacoes(topic.id, selecao, true);
              }}
              className="ml-auto shrink-0 rounded border border-line px-1.5 py-0.5 text-[10px] text-muted hover:border-accent hover:text-accent"
              title="O trecho vai citado pras anotações, pra você completar com as suas palavras"
            >
              Anotar isto
            </button>
          </label>
        )}
        <div className="flex flex-wrap gap-1">
          {/* Aponta o pedaço que travou: vira uma carta desenhada ao lado do chat (e vai pra Lousa). */}
          <button
            type="button"
            disabled={!aiOn || !ctx}
            onPointerDown={() => {
              const s = window.getSelection();
              const texto = s?.toString().trim() ?? '';
              selecionadoAntes.current = texto ? { texto, noChat: !!(s?.anchorNode && caixa.current?.contains(s.anchorNode)) } : null;
            }}
            onClick={travei}
            className="rounded border border-warn/70 bg-warn/10 px-2 py-1 text-[10px] font-bold text-warn hover:bg-warn/20 disabled:opacity-50"
            title="Selecione o pedaço que não entendeu (no quadro ou no texto) e aperte: o professor desenha só aquilo numa carta"
          >
            Travei aqui
          </button>
          {/* Travou numa conta que a aula supõe? Parêntese desenhado, sem parar a aula nem o chat. */}
          <button
            type="button"
            disabled={!aiOn}
            onClick={() => useGavetaBase.getState().abrir({ topicId: topic.id, duvida: usarSelecao && selecao ? `não sei isso: "${selecao.slice(0, 160)}"` : undefined })}
            className="rounded border border-info/60 px-2 py-1 text-[10px] text-info hover:bg-info/10 disabled:opacity-50"
            title="Não sabe a conta que a aula usa? O professor explica desenhando, num parêntese"
          >
            {selecao && usarSelecao ? 'Não sei isso (base)' : 'Travei numa base'}
          </button>
          {ATALHOS.map((a) => (
            <button key={a.tipo} type="button" disabled={!aiOn || loading} onClick={() => enviar(a.pedido, a.tipo)} className="rounded border border-line px-2 py-1 text-[10px] hover:border-accent hover:text-accent disabled:opacity-50">
              {a.rotulo}
            </button>
          ))}
        </div>
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            enviar(texto);
          }}
        >
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={aiOn ? 'Pergunte ou peça um ajuste…' : 'Conecte um modelo pra usar o chat'}
            disabled={!aiOn}
            className="min-w-0 flex-1 rounded border border-line bg-bg px-2 py-1.5 text-sm text-fg"
          />
          <button type="submit" disabled={!aiOn || loading || !texto.trim()} className="rounded border border-accent px-2.5 text-accent hover:bg-accent/10 disabled:opacity-50" aria-label="Enviar">
            <Send size={14} />
          </button>
        </form>
      </div>
    </aside>
  );

  if (celular || embaixo || solto) return caixaChat;
  return (
    <NaColunaLateral>
      <Divisor
        rotulo="Largura do chat"
        valor={larguraVisivel}
        min={minL}
        max={maxTela}
        className="coluna-encaixada z-30"
        aoComecar={() => (larguraAntes.current = larguraVisivel)}
        // O chat está à direita: arrastar pra esquerda (dx negativo) deixa ele mais largo.
        aoMover={(dx) => mudar({ chatLargura: Math.min(maxTela, larguraAntes.current - dx) })}
        aoTeclar={(passo) => mudar({ chatLargura: Math.min(maxTela, larguraVisivel - passo) })}
        aoResetar={() => mudar({ chatLargura: 380 })}
      />
      {caixaChat}
    </NaColunaLateral>
  );
}
