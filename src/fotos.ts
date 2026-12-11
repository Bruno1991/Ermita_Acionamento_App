/**
 * Fotos anexadas, guardadas no IndexedDB do aparelho (o localStorage não guarda imagens). Assim elas sobrevivem
 * quando o Android fecha o app em segundo plano (ao abrir a câmera ou o WhatsApp, por exemplo). Sem IndexedDB
 * (navegador restrito), as fotos ficam só na memória, como no modelo original.
 */

export interface Foto {
  id: string;
  blob: Blob;
}

const BANCO = 'ermita_acionamento';
const LOJA = 'fotos';

let conexao: Promise<IDBDatabase | null> | null = null;

function abrir(): Promise<IDBDatabase | null> {
  conexao ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(BANCO, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(LOJA, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return conexao;
}

/** Executa uma operação numa transação e espera ela gravar de verdade no disco. */
async function transacao<T>(modo: IDBTransactionMode, op: (loja: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await abrir();
  if (!db) return undefined;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LOJA, modo, { durability: 'strict' });
    const req = op(tx.objectStore(LOJA));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? new Error('falha no IndexedDB'));
    tx.onabort = () => reject(tx.error ?? new Error('transação cancelada'));
  });
}

interface Registro extends Foto {
  /** Momento em que foi anexada: a lista volta nesta ordem. */
  ordem: number;
}

let ultimaOrdem = 0;

/** As fotos guardadas, na ordem em que foram anexadas. */
export async function listarFotos(): Promise<Foto[]> {
  const todos = (await transacao<Registro[]>('readonly', (l) => l.getAll())) ?? [];
  return todos.sort((a, b) => a.ordem - b.ordem).map(({ id, blob }) => ({ id, blob }));
}

export async function guardarFoto(blob: Blob): Promise<Foto> {
  // Estritamente crescente, mesmo com várias fotos no mesmo milissegundo (galeria com seleção múltipla).
  ultimaOrdem = Math.max(Date.now(), ultimaOrdem + 1);
  const registro: Registro = { id: crypto.randomUUID(), blob, ordem: ultimaOrdem };
  await transacao('readwrite', (l) => l.add(registro));
  return { id: registro.id, blob };
}

export async function removerFoto(id: string): Promise<void> {
  await transacao('readwrite', (l) => l.delete(id));
}

export async function limparFotos(): Promise<void> {
  await transacao('readwrite', (l) => l.clear());
}
