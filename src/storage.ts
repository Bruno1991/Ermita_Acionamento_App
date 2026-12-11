import { espelhoMaisNovo, type Gravacao, gravarEspelho } from './espelho';
import {
  ACESSOS,
  acionamentoVazio,
  BITOLAS,
  CASOS,
  COMUNICACOES,
  naOrdem,
  OUTRO,
  PERGUNTAS,
  REDES_PRIMARIAS,
  REDES_SECUNDARIAS,
  RESPOSTAS,
  type Acionamento,
  type Escolha,
  type Resposta,
} from './domain/formulario';
import { HISTORICO_KEPT, type AppData, type Registro } from './domain/types';

export const STORAGE_KEY = 'ermita_acionamento:v1';
/** Número da última gravação (o espelho no IndexedDB guarda o mesmo número; ver espelho.ts). */
export const SEQ_KEY = 'ermita_acionamento:v1:seq';

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

// --- Leitura tipada dos dados salvos (o mesmo esquema do Ferracine Prod) ----------------------------------

/** Valor que um leitor devolve quando o campo não serve: o item inteiro (acionamento do histórico) é descartado. */
export const INVALIDO = Symbol('inválido');

/** Lê um campo salvo e devolve o valor no formato atual (ou INVALIDO). */
export type Leitor<V> = (v: unknown) => V | typeof INVALIDO;

/**
 * Um leitor para cada campo do tipo, inclusive os opcionais, e nenhum a mais. Campo novo no tipo sem leitor aqui não
 * compila: se compilasse, seria descartado calado na primeira abertura (o app grava no formato atual ao abrir).
 */
export type Esquema<T> = { [K in keyof Required<T>]: Leitor<T[K]> };

/** Monta o objeto só com os campos do esquema; campo opcional lido como `undefined` fica de fora. */
export function montar<T>(esquema: Esquema<T>, raw: unknown): T | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<keyof T, unknown>> = {};
  for (const k of Object.keys(esquema) as (keyof T)[]) {
    const v = esquema[k]((raw as Partial<Record<keyof T, unknown>>)[k]);
    if (v === INVALIDO) return undefined;
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

/** Lista salva: cada item montado pelo esquema; o que não serve sai. */
function lista<T>(esquema: Esquema<T>, raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const v = montar(esquema, item);
    return v === undefined ? [] : [v];
  });
}

/** Só as opções da lista, sem repetir, na ordem da lista. */
const marcados = (opcoes: readonly string[], v: unknown): string[] => (Array.isArray(v) ? naOrdem(opcoes, v) : []);

/** Escolha com "Outro": opção que não existe mais volta a "nada escolhido"; o texto do Outro fica. */
function escolha(opcoes: readonly string[], v: unknown): Escolha {
  const e = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const opcao = texto(e.opcao);
  return { opcao: opcao === OUTRO || opcoes.includes(opcao) ? opcao : '', outro: texto(e.outro) };
}

const resposta = (v: unknown): Resposta | '' => ((RESPOSTAS as readonly unknown[]).includes(v) ? (v as Resposta) : '');

/**
 * O formulário, campo a campo, na ordem com que o app grava (`acionamentoVazio`): diferente, o JSON mudaria e o app
 * regravaria tudo a cada abertura (há teste). Nada aqui invalida: o que não serve volta vazio.
 */
const ACIONAMENTO: Esquema<Acionamento> = {
  casos: (v) => marcados(CASOS, v),
  confirmacoes: (v) => PERGUNTAS.map((_, i) => resposta(Array.isArray(v) ? v[i] : undefined)),
  ocorrencia: texto,
  equipe: texto,
  endereco: texto,
  acesso: (v) => escolha(ACESSOS, v),
  comunicacao: (v) => marcados(COMUNICACOES, v),
  redePrimaria: (v) => escolha(REDES_PRIMARIAS, v),
  bitola: (v) => escolha(BITOLAS, v),
  redeSecundaria: (v) => escolha(REDES_SECUNDARIAS, v),
  identificado: texto,
  servico: texto,
  material: texto,
  fone: texto,
};

const ID: Leitor<string> = (v) => texto(v) || INVALIDO;
const acionamento = (v: unknown): Acionamento => montar(ACIONAMENTO, v) ?? acionamentoVazio();

/** Acionamento do histórico: sem id (as fotos são achadas por ele) ou sem os dados, é descartado. */
/** Data ISO válida (data ilegível mostraria "NaN/NaN" no histórico e desordenaria o "Limpar" da correção). */
const DATA: Leitor<string> = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : INVALIDO);

const REGISTRO: Esquema<Registro> = {
  id: ID,
  dados: (v) => montar(ACIONAMENTO, v) ?? INVALIDO,
  finalizadoEm: DATA,
  baixadaEm: texto,
  fotos: (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0),
};

/** Tudo o que o app guarda. Sem a versão 1, o dado não é deste app: começa vazio. */
const DADOS: Esquema<AppData> = {
  versao: (v) => (v === 1 ? 1 : INVALIDO),
  rascunho: acionamento,
  historico: (v) => lista(REGISTRO, v).slice(0, HISTORICO_KEPT),
  reaberta: (v) => montar(REGISTRO, v) ?? null,
};

export function emptyData(): AppData {
  return { versao: 1, rascunho: acionamentoVazio(), historico: [], reaberta: null };
}

// --- Regras do histórico ------------------------------------------------------------------------------------

/** Acionamento recém-finalizado no topo; passando de HISTORICO_KEPT, o mais antigo sai. */
export function pushRegistro(historico: readonly Registro[], r: Registro): Registro[] {
  return [r, ...historico].slice(0, HISTORICO_KEPT);
}

export function removerRegistro(historico: readonly Registro[], r: Registro): Registro[] {
  return historico.filter((x) => x.id !== r.id);
}

/** O que sairia do histórico se mais um fosse finalizado agora (para avisar se ainda não foi baixado). */
export function saiAoFinalizar(d: AppData): Registro | undefined {
  return d.historico.length >= HISTORICO_KEPT ? d.historico[HISTORICO_KEPT - 1] : undefined;
}

/**
 * "Finalizar": o formulário vai para o topo do histórico (PDF ainda não baixado) e volta vazio, com o número do
 * WhatsApp. Devolve os grupos de fotos que deixam de existir (o que saiu do histórico e a versão antiga do corrigido).
 */
export function finalizarDados(d: AppData, id: string, finalizadoEm: string, fotos: number): string[] {
  const novo: Registro = { id, dados: d.rascunho, finalizadoEm, baixadaEm: '', fotos };
  const antes = d.historico;
  d.historico = pushRegistro(antes, novo);
  const saiu = antes.filter((r) => !d.historico.includes(r)).map((r) => r.id);
  const grupos = d.reaberta ? [...saiu, d.reaberta.id] : saiu;
  d.rascunho = acionamentoVazio(d.rascunho.fone);
  d.reaberta = null;
  return grupos;
}

/** "Editar": o acionamento volta ao formulário e sai do histórico; o original fica guardado até finalizar ou limpar. */
export function reabrirDados(d: AppData, r: Registro): void {
  d.rascunho = r.dados;
  d.historico = removerRegistro(d.historico, r);
  d.reaberta = r;
}

/**
 * "Limpar": o formulário volta vazio (com o número do WhatsApp). Se era a correção de um acionamento ("Editar"), ele
 * volta ao histórico como estava, no lugar dele pela data.
 */
export function limparDados(d: AppData): void {
  if (d.reaberta) d.historico = [...d.historico, d.reaberta].sort((a, b) => b.finalizadoEm.localeCompare(a.finalizadoEm)).slice(0, HISTORICO_KEPT);
  d.rascunho = acionamentoVazio(d.rascunho.fone);
  d.reaberta = null;
}

// --- Gravação (localStorage + espelho no IndexedDB, como no Ferracine Prod) ---------------------------------

/**
 * Lê o estado salvo; dado ausente ou corrompido vira estado vazio. Os esquemas acima montam cada objeto só com os
 * campos atuais; se o resultado difere do que estava gravado, grava já no formato atual. `espelho` (IndexedDB, lido
 * ANTES: gravar primeiro passaria por cima dele) vale se for mais novo que o localStorage (o Chrome grava em disco com
 * atraso e o Android pode ter matado o app) ou se o localStorage sumiu ou está ilegível.
 */
export function loadData(store: KeyValueStore, espelho: Gravacao | null = null): AppData {
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    // sem acesso ao localStorage: sobra o espelho
  }
  const data = raw === null ? null : montarDados(raw);
  const recuperado = espelho && (!data || espelhoMaisNovo(lerSeq(store), espelho)) ? montarDados(espelho.json) : null;
  if (espelho && recuperado) {
    contagem.set(store, espelho.seq); // a próxima gravação continua a contagem do espelho
    saveData(store, recuperado);
    return recuperado;
  }
  if (!data) return emptyData(); // ausente ou ilegível: não grava por cima
  if (JSON.stringify(data) !== raw) saveData(store, data);
  return data;
}

/** JSON gravado → estado atual (pelos esquemas); null se ilegível. */
function montarDados(raw: string): AppData | null {
  let current: unknown;
  try {
    current = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!current || typeof current !== 'object') return null;
  return montar(DADOS, current) ?? null;
}

/** Última gravação feita nesta abertura: a contagem não volta atrás nem com o localStorage fora do ar. */
const contagem = new WeakMap<KeyValueStore, number>();

/** Número da última gravação (0 = nenhuma ou ilegível). */
export function lerSeq(store: KeyValueStore): number {
  let gravado = 0;
  try {
    gravado = Number(store.getItem(SEQ_KEY)) || 0;
  } catch {
    // sem acesso ao localStorage: vale a contagem desta abertura
  }
  return Math.max(gravado, contagem.get(store) ?? 0);
}

/**
 * Grava o estado com o próximo número de gravação, no espelho do IndexedDB (espelho.ts) e no localStorage. Retorna
 * false se o localStorage recusar (cota cheia, modo privado); o espelho é gravado assim mesmo.
 */
export function saveData(store: KeyValueStore, data: AppData): boolean {
  const json = JSON.stringify(data);
  const seq = lerSeq(store) + 1;
  contagem.set(store, seq);
  gravarEspelho({ seq, json });
  try {
    store.setItem(STORAGE_KEY, json);
    store.setItem(SEQ_KEY, String(seq));
    return true;
  } catch {
    return false;
  }
}
