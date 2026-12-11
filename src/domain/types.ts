import type { Acionamento } from './formulario';

/** Quantos acionamentos finalizados ficam no histórico (o mais antigo sai, com as fotos dele). */
export const HISTORICO_KEPT = 10;

/** Acionamento finalizado, no histórico (botão do topo): o PDF é montado dele quando pedido. */
export interface Registro {
  /** Também o grupo das fotos dele no IndexedDB (src/fotos.ts). */
  id: string;
  dados: Acionamento;
  /** ISO do momento em que foi finalizado (data do nome do PDF). */
  finalizadoEm: string;
  /** ISO do último "Baixar PDF"; '' = ainda não baixado (o histórico avisa). */
  baixadaEm: string;
  /** Quantas fotos foram junto (as fotos ficam no IndexedDB). */
  fotos: number;
}

/** Tudo o que o app guarda no localStorage (as fotos ficam no IndexedDB). */
export interface AppData {
  versao: 1;
  /** O formulário aberto, gravado a cada alteração. */
  rascunho: Acionamento;
  /** Os últimos finalizados, o mais recente primeiro (no máximo HISTORICO_KEPT). */
  historico: Registro[];
  /** O acionamento original enquanto ele é corrigido pelo "Editar" ("Limpar" o devolve ao histórico como estava). */
  reaberta: Registro | null;
}
