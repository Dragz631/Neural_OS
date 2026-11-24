import { Copy, Download, KeyRound, LogOut, Power, RefreshCw, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, ErrorNote, Input, Modal } from './ui';

// "Usar no celular": o PC abre um túnel (qualquer rede, até 5G) sozinho no `npm run dev`.
// Com senha criada, o celular entra com ela e fica 30 dias conectado; sem senha, PIN de uma vez.

interface Estado {
  cloudflared: 'ok' | 'faltando';
  instalacao: { fase: 'parado' | 'baixando' | 'pronto' | 'erro'; baixado?: number; total?: number; erro?: string };
  subindo: boolean;
  ativo: boolean;
  url?: string;
  pin?: string;
  pinExpiraEm?: number;
  aparelhos: number;
  temSenha: boolean;
  erro?: string;
  podeInstalar: boolean;
}

async function chamar<T>(rota: string, post = false, corpo?: unknown): Promise<T> {
  const r = await fetch(rota, post ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined } : undefined);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro ?? `Erro ${r.status}`);
  return d as T;
}

export function AcessoCelular({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [e, setE] = useState<Estado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [trocando, setTrocando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const gravarSenha = async () => {
    setErro(null);
    setAviso(null);
    if (senha !== senha2) return setErro('As duas senhas não estão iguais.');
    try {
      await chamar('/__acesso/senha', true, { senha });
      setSenha('');
      setSenha2('');
      setTrocando(false);
      setAviso('Senha gravada. No celular, entre com ela (e deixe o celular salvar).');
    } catch (x) {
      setErro(x instanceof Error ? x.message : String(x));
    }
    await ler();
  };

  const ler = useCallback(async () => {
    try {
      setE(await chamar<Estado>('/__acesso/estado'));
    } catch {
      setE(null);
    }
  }, []);

  // Enquanto aberto, olha o estado a cada 2 s (o túnel leva alguns segundos pra subir).
  useEffect(() => {
    if (!open) return;
    void ler();
    const id = setInterval(() => {
      void ler();
      setAgora(Date.now());
    }, 2000);
    return () => clearInterval(id);
  }, [open, ler]);

  const acao = async (rota: string) => {
    setErro(null);
    try {
      await chamar(rota, true);
    } catch (x) {
      setErro(x instanceof Error ? x.message : String(x));
    }
    await ler();
  };

  const copiar = async (texto: string, chave: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(chave);
      setTimeout(() => setCopiado(null), 1500);
    } catch {
      /* sem permissão da área de transferência: a pessoa copia na mão */
    }
  };

  const restaMin = e?.pinExpiraEm ? Math.max(0, Math.ceil((e.pinExpiraEm - agora) / 60_000)) : 0;
  const baixando = e?.instalacao.fase === 'baixando';
  const mb = (n?: number) => (n ? `${Math.round(n / 1_000_000)} MB` : '');

  return (
    <Modal open={open} onClose={onClose} title="Usar no celular // de qualquer rede">
      <div className="space-y-4 text-sm">
        <p className="text-xs leading-relaxed text-muted">
          O app continua rodando <b className="text-fg">no seu computador</b> (as chaves e o seu cofre ficam aqui). Ao rodar <code>npm run dev</code>, o link do celular abre sozinho e aparece no terminal. Se a internet cair, ele se religa sozinho (o link muda). Com <b className="text-fg">senha</b>, o celular fica <b className="text-fg">30 dias conectado</b>. Funciona no 5G e em qualquer Wi-Fi. O <b className="text-fg">progresso é o mesmo</b> nos dois, ao vivo: o que você faz no celular aparece no PC, e vice-versa.
        </p>

        {!e && <ErrorNote error="Não consegui falar com o servidor do app. Ele está ligado (npm run dev)?" />}
        <ErrorNote error={erro ?? e?.erro} />

        {e && e.cloudflared === 'faltando' && (
          <section className="space-y-2 rounded border border-line bg-bg p-3">
            <p className="rounded border-l-2 border-accent bg-accent/5 px-2 py-1 text-xs">
              <b className="text-accent">Agora:</b> instale o túnel (uma vez só). É o <b>cloudflared</b> da Cloudflare, gratuito e sem conta, uns 40 MB. Ele fica só nesta pasta do app.
            </p>
            {e.podeInstalar ? (
              <Button variant="primary" onClick={() => void acao('/__acesso/instalar')} disabled={baixando}>
                <Download size={14} /> {baixando ? `Baixando… ${mb(e.instalacao.baixado)}${e.instalacao.total ? ` de ${mb(e.instalacao.total)}` : ''}` : 'Instalar o túnel'}
              </Button>
            ) : (
              <p className="text-xs">
                No Mac, abra o Terminal e rode: <code className="rounded bg-panel-2 px-1">brew install cloudflared</code>
              </p>
            )}
            {e.instalacao.fase === 'erro' && <ErrorNote error={e.instalacao.erro} />}
          </section>
        )}

        {e && e.cloudflared === 'ok' && !e.ativo && (
          <section className="space-y-2 rounded border border-line bg-bg p-3">
            <p className="rounded border-l-2 border-accent bg-accent/5 px-2 py-1 text-xs">
              <b className="text-accent">Agora:</b> aperte "Abrir acesso". Em poucos segundos aparecem o endereço e o PIN.
            </p>
            <Button variant="primary" onClick={() => void acao('/__acesso/abrir')} disabled={e.subindo}>
              <Smartphone size={14} /> {e.subindo ? 'Abrindo o túnel…' : 'Abrir acesso pelo celular'}
            </Button>
          </section>
        )}

        {e && (
          <section className="space-y-2 rounded border border-line bg-bg p-3">
            <p className="flex items-center gap-1.5 text-xs font-bold text-fg">
              <KeyRound size={13} className="text-accent" /> Senha do celular {e.temSenha && <Badge color="var(--color-accent)">criada</Badge>}
            </p>
            {e.temSenha && !trocando ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="min-w-0 flex-1">O celular entra com a senha e fica 30 dias conectado. Se o link mudar, é só digitar a senha de novo (ou deixar o celular preencher).</span>
                <Button onClick={() => setTrocando(true)}>Trocar senha</Button>
              </div>
            ) : (
              <form
                className="space-y-2"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  void gravarSenha();
                }}
              >
                <p className="text-xs text-muted">Só você usa. Crie uma senha (6+ caracteres): o celular entra com ela em vez do PIN.{e.temSenha && ' Trocar desconecta os aparelhos.'}</p>
                <input type="text" name="username" value="hugo" autoComplete="username" readOnly hidden />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input type="password" autoComplete="new-password" placeholder="senha nova" value={senha} onChange={(x) => setSenha(x.target.value)} />
                  <Input type="password" autoComplete="new-password" placeholder="repita a senha" value={senha2} onChange={(x) => setSenha2(x.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" variant="primary" disabled={senha.length < 6 || !senha2}>
                    <KeyRound size={13} /> Gravar senha
                  </Button>
                  {trocando && <Button onClick={() => setTrocando(false)}>Cancelar</Button>}
                </div>
              </form>
            )}
            {aviso && <p className="text-xs text-accent">{aviso}</p>}
            {e.aparelhos > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="flex-1">{e.aparelhos} aparelho(s) conectado(s).</span>
                <Button onClick={() => confirm('Desconectar todos os celulares? Eles vão ter que entrar de novo.') && void acao('/__acesso/desconectar')}>
                  <LogOut size={13} /> Desconectar todos
                </Button>
              </div>
            )}
          </section>
        )}

        {e?.ativo && (
          <section className="space-y-3 rounded border border-accent/40 bg-bg p-3">
            <Badge color="var(--color-accent)">acesso aberto</Badge>
            <ol className="space-y-3 text-xs leading-relaxed">
              <li>
                <b className="text-accent">1.</b> No celular, aponte a câmera pro QR (ou abra o endereço):
                <img src={`/__acesso/qr.svg?u=${encodeURIComponent(e.url ?? '')}`} alt="QR code do endereço do celular" width={168} height={168} className="mt-2 rounded border border-accent/40 bg-[#e6f5e6] p-1" />
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all rounded bg-panel-2 px-2 py-1.5 text-fg">{e.url}</code>
                  <Button onClick={() => e.url && void copiar(e.url, 'url')} title="Copiar o endereço">
                    <Copy size={13} /> {copiado === 'url' ? 'ok' : ''}
                  </Button>
                </div>
              </li>
              <li>
                <b className="text-accent">2.</b> {e.temSenha ? 'Entre com a sua senha. Sem ela por perto? Use este PIN:' : 'Digite este PIN quando ele pedir:'}
                {e.pin ? (
                  <div className="mt-1 flex items-center gap-3">
                    <span className="rounded border border-accent bg-accent/10 px-4 py-2 font-mono text-3xl font-bold tracking-[0.35em] text-accent">{e.pin}</span>
                    <span className="text-muted">vale mais {restaMin} min, e só uma vez</span>
                  </div>
                ) : (
                  <p className={e.temSenha ? 'mt-1 text-muted' : 'mt-1 text-warn'}>{e.temSenha ? 'Nenhum PIN ativo. Gere um abaixo se precisar.' : 'O PIN já foi usado ou venceu. Gere outro abaixo (só se for entrar com outro aparelho).'}</p>
                )}
              </li>
              <li>
                <b className="text-accent">3.</b> Pronto. {e.aparelhos > 0 ? `${e.aparelhos} aparelho(s) conectado(s).` : 'Quando entrar, aparece aqui quantos aparelhos estão conectados.'}
              </li>
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void acao('/__acesso/novo-pin')}>
                <RefreshCw size={13} /> Gerar outro PIN
              </Button>
              <Button variant="danger" onClick={() => void acao('/__acesso/fechar')}>
                <Power size={13} /> Fechar o acesso
              </Button>
            </div>
            <p className="text-[11px] text-muted">Fechar derruba o túnel (até o próximo npm run dev). Pra tirar um celular, use "Desconectar todos". Não compartilhe o endereço, a senha nem o PIN.</p>
          </section>
        )}
      </div>
    </Modal>
  );
}
