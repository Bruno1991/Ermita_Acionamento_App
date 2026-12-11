import {
  ACESSOS,
  acionamentoVazio,
  BITOLAS,
  CASOS,
  COMUNICACOES,
  OUTRO,
  PERGUNTAS,
  REDES_PRIMARIAS,
  REDES_SECUNDARIAS,
  RESPOSTAS,
  type Acionamento,
  type Escolha,
  naOrdem,
  type Resposta,
} from './formulario';

/**
 * Rascunho gravado no aparelho: `{ versao, dados }`. A leitura monta campo a campo e descarta o que não for válido
 * (valor de outra versão, opção que não existe mais, tipo errado): o app nunca abre com um estado impossível.
 * Esquema novo e incompatível: suba RASCUNHO_VERSAO e escreva a conversão em `lerRascunho`.
 */
const RASCUNHO_VERSAO = 1;

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Só as opções da lista, sem repetir, na ordem da lista. */
const marcados = (lista: readonly string[], v: unknown): string[] => (Array.isArray(v) ? naOrdem(lista, v) : []);

function escolha(lista: readonly string[], v: unknown): Escolha {
  const e = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const opcao = texto(e.opcao);
  return { opcao: opcao === OUTRO || lista.includes(opcao) ? opcao : '', outro: texto(e.outro) };
}

function resposta(v: unknown): Resposta | '' {
  return (RESPOSTAS as readonly unknown[]).includes(v) ? (v as Resposta) : '';
}

/**
 * Um leitor por campo: campo novo em `Acionamento` sem leitor aqui não compila (senão a primeira abertura o apagaria).
 */
const LEITORES: { [K in keyof Acionamento]: (v: unknown) => Acionamento[K] } = {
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

/** JSON gravado → formulário. Ilegível ou de outra versão: formulário vazio. */
export function lerRascunho(json: string | null): Acionamento {
  if (!json) return acionamentoVazio();
  let bruto: unknown;
  try {
    bruto = JSON.parse(json);
  } catch {
    return acionamentoVazio();
  }
  if (!bruto || typeof bruto !== 'object') return acionamentoVazio();
  const { versao, dados } = bruto as { versao?: unknown; dados?: unknown };
  if (versao !== RASCUNHO_VERSAO || !dados || typeof dados !== 'object') return acionamentoVazio();
  const d = dados as Record<string, unknown>;
  const a = {} as Record<keyof Acionamento, unknown>;
  for (const k of Object.keys(LEITORES) as (keyof Acionamento)[]) a[k] = LEITORES[k](d[k]);
  return a as Acionamento;
}

export function gravarRascunho(a: Acionamento): string {
  return JSON.stringify({ versao: RASCUNHO_VERSAO, dados: a });
}
