import { type Esquema, texto } from 'kit-campo/esquema';
import { criarRegistros, type Formulario } from 'kit-campo/registros';
import { lerEquipeDaFolha, semEquipeDaFolha } from 'kit-campo/turno';
import { ACESSOS, type Acionamento, acionamentoVazio, BITOLAS, CASOS, COMUNICACOES, type Escolha, estaVazio, naOrdem, OUTRO, PERGUNTAS, REDES_PRIMARIAS, REDES_SECUNDARIAS, type Resposta, RESPOSTAS, type Varias, variasDe } from './domain/formulario';

export const STORAGE_KEY = 'ferramentas:acionamento:v1';

/** Só as opções da lista, sem repetir, na ordem da lista. */
const marcados = (opcoes: readonly string[], v: unknown): string[] => (Array.isArray(v) ? naOrdem(opcoes, v) : []);

/** Escolha com "Outro": opção que não existe mais volta a "nada escolhido"; o texto do Outro fica. */
function escolha(opcoes: readonly string[], v: unknown): Escolha {
  const e = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const opcao = texto(e.opcao);
  return { opcao: opcao === OUTRO || opcoes.includes(opcao) ? opcao : '', outro: texto(e.outro) };
}

/** Várias com "Outro"; gravado por uma versão de escolha única (sem `marcados`), a opção dela vira a marcada. */
function varias(opcoes: readonly string[], v: unknown): Varias {
  const e = escolha(opcoes, v);
  const m = (v as { marcados?: unknown } | null)?.marcados;
  return variasDe(opcoes, Array.isArray(m) ? m : e.opcao ? [e.opcao] : [], e.outro);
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
  acesso: (v) => varias(ACESSOS, v),
  comunicacao: (v) => marcados(COMUNICACOES, v),
  redePrimaria: (v) => escolha(REDES_PRIMARIAS, v),
  bitola: (v) => escolha(BITOLAS, v),
  redeSecundaria: (v) => escolha(REDES_SECUNDARIAS, v),
  identificado: texto,
  servico: texto,
  material: texto,
  equipeDaFolha: lerEquipeDaFolha,
};

// Em uso (Editar do histórico, Finalizar): a equipe que veio sozinha da Folha não conta.
export const FORMULARIO: Formulario<Acionamento> = { esquema: ACIONAMENTO, vazio: acionamentoVazio, estaVazio: (a) => estaVazio(semEquipeDaFolha(a)) };
export const registros = criarRegistros(STORAGE_KEY, FORMULARIO);
