// Mini "chave → valor" em cima do IndexedDB do navegador.
// Usado pras lousas do Excalidraw, que podem ter imagens e passar do limite
// de ~5 MB do localStorage.
//
// A conexão pode ser FECHADA pelo navegador (pouco espaço em disco, outra aba atualizando,
// limpeza do sistema). Antes a conexão morta ficava guardada pra sempre e todo acesso dava
// "The database connection is closing": o quadro não carregava nem desenhava a aula
// (Hugo, 27/11/2026, véspera da prova). Agora: conexão fechada é esquecida e reaberta,
// e cada acesso tenta de novo uma vez.

const DB_NAME = 'neural-os';
const STORE = 'kv';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    // Sem número de versão: abre a que existir (1ª vez cria a 1). Pedir a 1 quebraria se outra aba subisse a versão.
    const req = indexedDB.open(DB_NAME);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Fechou (pelo navegador ou por uma versão nova em outra aba): a próxima chamada reabre.
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('O banco do quadro está ocupado por outra aba. Feche as outras abas do Neural-OS e recarregue.'));
    };
  });
  return dbPromise;
}

function tentar<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  try {
    return await tentar(mode, fn);
  } catch {
    // Conexão morta ("is closing") ou falha passageira: esquece a conexão e tenta mais uma vez.
    dbPromise = null;
    return tentar(mode, fn);
  }
}

export const idbGet = <T>(key: string) => run<T | undefined>('readonly', (s) => s.get(key));
export const idbSet = (key: string, value: unknown) => run('readwrite', (s) => s.put(value, key)).then(() => undefined);
export const idbDel = (key: string) => run('readwrite', (s) => s.delete(key)).then(() => undefined);
