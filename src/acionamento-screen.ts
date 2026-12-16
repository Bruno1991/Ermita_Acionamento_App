import { Cable, ChevronDown, CircleCheck, CircleMinus, CircleX, ClipboardList, FileText, type IconNode, ListChecks, TriangleAlert, Wrench } from 'lucide';
import {
  ACESSOS,
  BITOLAS,
  CASOS,
  COMUNICACOES,
  OUTRO,
  PERGUNTAS,
  REDES_PRIMARIAS,
  REDES_SECUNDARIAS,
  type Resposta,
  RESPOSTAS,
  type Acionamento,
  type Escolha,
  estaVazio,
  variasDe,
} from './domain/formulario';
import { montarMensagem } from './domain/mensagem';
import { camposFaltando } from './domain/validacao';
import { acoesFormulario } from 'kit-campo/acoes';
import type { TelaProps } from 'kit-campo/app-registros';
import { copiarTexto } from 'kit-campo/copiar';
import { BTN_CHOICE, BTN_CHOICE_VARIAS, BTN_LINK, byId, ESCOLHA_NAO, gradeBotoes, h, icon, marcarEscolha, PAINEL, secao } from 'kit-campo/dom';
import { avisarFaltando } from 'kit-campo/feedback';
import { listaComOutro } from 'kit-campo/lista-outro';
import { campoOcorrencia } from 'kit-campo/ocorrencia';
import { lerTurno, receberEquipe } from 'kit-campo/turno';

type ChaveEscolha = 'acesso' | 'redePrimaria' | 'redeSecundaria' | 'bitola';
type ChaveTexto = 'ocorrencia' | 'equipe' | 'endereco' | 'identificado' | 'servico' | 'material';
type ChaveLista = 'casos' | 'comunicacao';

/** Uma opção de um grupo: o botão de escolha da Folha (SIM/NÃO, Solo/Dupla). */
interface Opcao {
  valor: string;
  rotulo: string;
  icone?: IconNode;
  /** Cores quando marcada (sem isto, ESCOLHA_ON). */
  marcada?: string;
}

/** SIM e NÃO com o ícone e a cor da Folha; N/A como o NÃO. */
const RESPOSTA: Record<Resposta, Pick<Opcao, 'icone' | 'marcada'>> = {
  Sim: { icone: CircleCheck },
  Não: { icone: CircleX, marcada: ESCOLHA_NAO },
  'N/A': { icone: CircleMinus, marcada: ESCOLHA_NAO },
};

const DICA = 'text-xs text-muted';

/** Marca ou desmarca `v` (escolha de várias). */
const alternar = (lista: readonly string[], v: string): string[] => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

/**
 * A tela do acionamento: o formulário (montado a partir de domain/formulario.ts), as fotos, a prévia da mensagem e as
 * ações no fim. Cada alteração atualiza o estado, a prévia e o rascunho gravado, sem redesenhar (o foco e o teclado
 * ficam). Os ids dos campos são os do modelo original (o e2e compara as duas mensagens).
 */
export function acionamentoScreen(p: TelaProps<Acionamento>): HTMLElement {
  const a: Acionamento = structuredClone(p.inicial);
  /** Campos "Outro" e quando cada um aparece. */
  const outros: { el: HTMLElement; visivel: () => boolean }[] = [];
  // No hub, um acionamento novo recebe a equipe do cabeçalho da Folha (gravada junto com a próxima alteração).
  const turno = lerTurno();
  receberEquipe(a, p.reaberta === null, estaVazio, turno);
  const previa = h('pre', { id: 'preview', class: `${PAINEL} p-4 text-sm text-fg whitespace-pre-wrap break-words font-sans` });

  function atualizar(): void {
    for (const o of outros) o.el.hidden = !o.visivel();
    previa.textContent = montarMensagem(a);
  }

  function mudou(): void {
    atualizar();
    p.onChange(structuredClone(a));
  }

  // --- Peças do formulário ---------------------------------------------------------------------------------

  /**
   * Campo "Outro": aparece só com a opção OUTRO escolhida (`visivel`; null: quem mostra é a lista do kit); o texto fica
   * guardado mesmo escondido.
   */
  function campoOutro(chave: ChaveEscolha, id: string, placeholder: string, visivel: (() => boolean) | null = () => a[chave].opcao === OUTRO): HTMLInputElement {
    const el = h('input', { type: 'text', id, class: 'field', placeholder, 'aria-label': placeholder, value: a[chave].outro });
    el.addEventListener('input', () => {
      a[chave].outro = el.value; // `a` é cópia da tela; o que sai para gravar é outra cópia (mudou)
      mudou();
    });
    if (visivel) outros.push({ el, visivel });
    return el;
  }

  /** Botões de um grupo de escolha: `aoTocar` muda o estado, `marcado` diz o que pintar. */
  function opcoes(nome: string, lista: readonly Opcao[], marcado: (valor: string) => boolean, aoTocar: (valor: string) => void, variasMarcadas = false): HTMLButtonElement[] {
    const pintar = () => {
      for (const [i, o] of lista.entries()) marcarEscolha(botoes[i]!, marcado(o.valor), o.marcada);
    };
    const botoes = lista.map((o) =>
      h(
        'button',
        {
          type: 'button',
          class: `${variasMarcadas ? BTN_CHOICE_VARIAS : BTN_CHOICE} min-h-14 px-2 text-sm leading-tight`,
          'data-grupo': nome,
          'data-valor': o.valor,
          onClick: (ev) => {
            aoTocar(o.valor);
            pintar();
            ev.currentTarget?.dispatchEvent(new Event('change', { bubbles: true })); // tira o vermelho do grupo (marcarFaltando)
            mudou();
          },
        },
        o.icone && icon(o.icone, 'w-5 h-5 shrink-0'),
        o.rotulo,
      ),
    );
    pintar();
    return botoes;
  }

  const opcoesDe = (lista: readonly string[]): Opcao[] => lista.map((v) => ({ valor: v, rotulo: v }));

  /** Duas colunas iguais; a que sobra ocupa a linha de baixo inteira. */
  function grupo(id: string, rotulos: Record<string, string>, botoes: HTMLButtonElement[]): HTMLElement {
    const el = gradeBotoes(botoes);
    el.id = id;
    el.classList.add('opcoes');
    el.setAttribute('role', 'group');
    for (const [k, v] of Object.entries(rotulos)) el.setAttribute(k, v);
    return el;
  }

  /** Vários marcados; o id do grupo é o do modelo (`casos`, `comunicacao`). */
  const varias = (nome: string, chave: ChaveLista, lista: readonly string[], rotulos: Record<string, string>) =>
    grupo(
      chave,
      rotulos,
      opcoes(nome, opcoesDe(lista), (v) => a[chave].includes(v), (v) => {
        a[chave] = alternar(a[chave], v);
      }, true),
    );

  /** Escolha única com "Outro" (redes). O `id` do grupo é o do modelo. */
  function escolhaUnica(id: string, chave: 'redePrimaria' | 'redeSecundaria', titulo: string, lista: readonly string[], placeholder: string): HTMLElement {
    const botoes = opcoes(id, [...opcoesDe(lista), { valor: OUTRO, rotulo: 'Outro' }], (v) => a[chave].opcao === v, (v) => {
      a[chave] = { ...a[chave], opcao: v } satisfies Escolha;
    });
    return h('div', { class: 'flex flex-col gap-3' }, tituloGrupo(`${id}-titulo`, titulo), grupo(id, { 'aria-labelledby': `${id}-titulo` }, botoes), campoOutro(chave, `${id}_outro`, placeholder));
  }

  /** Condição de acesso: várias marcadas, com "Outro" (o grupo `acesso` fica marcado se faltar). */
  function acesso(): HTMLElement {
    const botoes = opcoes('acesso', [...opcoesDe(ACESSOS), { valor: OUTRO, rotulo: 'Outro' }], (v) => a.acesso.marcados.includes(v), (v) => {
      a.acesso = variasDe(ACESSOS, alternar(a.acesso.marcados, v), a.acesso.outro);
    }, true);
    return h(
      'div',
      { class: 'flex flex-col gap-3' },
      tituloGrupo('acesso-titulo', 'Condição de ACESSO ao local do serviço *'),
      grupo('acesso', { 'aria-labelledby': 'acesso-titulo' }, botoes),
      h('p', { class: DICA }, 'Pode marcar mais de um.'),
      campoOutro('acesso', 'acesso_outro', 'Descreva a condição de acesso', () => a.acesso.marcados.includes(OUTRO)),
    );
  }

  const tituloGrupo = (id: string, titulo: string) => h('p', { class: 'lbl', id }, titulo);

  /** Campo com o rótulo em cima (e, embaixo, o que vier junto). */
  const campo = (titulo: string, el: HTMLElement, ...resto: HTMLElement[]) => h('div', { class: 'flex flex-col gap-2' }, h('label', { class: 'lbl', for: el.id }, titulo), el, ...resto);

  function texto(chave: ChaveTexto, attrs: Record<string, string> = {}, longo = false): HTMLInputElement | HTMLTextAreaElement {
    const el = longo ? h('textarea', { id: chave, class: 'field', ...attrs }) : h('input', { type: 'text', id: chave, class: 'field', ...attrs });
    el.value = a[chave];
    el.addEventListener('input', () => {
      a[chave] = el.value;
      mudou();
    });
    return el;
  }

  /** A bitola: lista do kit com "Outra (digitar)", que abre o campo. */
  function bitola(): HTMLElement {
    const outro = campoOutro('bitola', 'bitola_outro', 'Digite a bitola', null);
    const escolha = listaComOutro({ id: 'bitola', vazio: 'Selecione…', campo: outro, rotuloOutro: 'Outra (digitar)' });
    escolha.opcoes(BITOLAS, a.bitola.opcao === OUTRO ? OUTRO : a.bitola.opcao);
    escolha.lista.addEventListener('change', () => {
      a.bitola = { ...a.bitola, opcao: escolha.outro() ? OUTRO : escolha.lista.value };
      mudou();
    });
    return campo('BITOLA da rede primária identificada no local', escolha.lista, outro);
  }

  function perguntas(): HTMLElement[] {
    return PERGUNTAS.map((pergunta, i) =>
      h(
        'div',
        { class: 'space-y-3 border-t border-fg/10 pt-4 first-of-type:border-t-0 first-of-type:pt-0', role: 'group', 'aria-labelledby': `q${i}-titulo` },
        h('p', { id: `q${i}-titulo`, class: 'text-sm font-bold text-fg' }, `${i + 1}. ${pergunta}`),
        h(
          'div',
          { class: 'grid grid-cols-3 gap-3' },
          opcoes(`q${i}`, RESPOSTAS.map((r) => ({ valor: r, rotulo: r.toUpperCase(), ...RESPOSTA[r] })), (v) => a.confirmacoes[i] === v, (v) => {
            a.confirmacoes = a.confirmacoes.map((r, j) => (j === i ? (v as Resposta) : r));
          }),
        ),
      ),
    );
  }

  // --- Ações ---------------------------------------------------------------------------------------------------

  /** Obrigatórios: marca o que falta, rola até o primeiro e avisa. */
  function validar(): boolean {
    return avisarFaltando(camposFaltando(a).map(byId), 'Preencha os campos obrigatórios (*)');
  }

  // Número e endereço: a lista da Folha (no hub) escreve nos dois.
  const ocorrencia = texto('ocorrencia', { inputmode: 'numeric', 'aria-required': 'true' });
  const endereco = texto('endereco', { 'aria-required': 'true' }, true);

  // --- Formulário ----------------------------------------------------------------------------------------------

  const form = h(
    'form',
    { id: 'f', class: 'space-y-6', autocomplete: 'off', novalidate: true, onSubmit: (e) => e.preventDefault() },
    secao('Tipo de caso', TriangleAlert, varias('caso', 'casos', CASOS, { 'aria-label': 'Tipo de caso' }), h('p', { class: DICA }, 'Pode marcar mais de um.')),
    secao('Em todos os casos confirmar', ListChecks, h('div', { id: 'perguntas', class: 'space-y-4' }, perguntas())),
    secao(
      'Dados do serviço',
      ClipboardList,
      campoOcorrencia('Número da Ocorrência *', { numero: ocorrencia, endereco }, turno),
      campo('Equipe *', texto('equipe', { 'aria-required': 'true' })),
      campo('Endereço do local do serviço / como chegar lá *', endereco),
      acesso(),
      h(
        'div',
        { class: 'space-y-3' },
        tituloGrupo('comunicacao-titulo', 'Meio de COMUNICAÇÃO disponível no local'),
        varias('comunicacao', 'comunicacao', COMUNICACOES, { 'aria-labelledby': 'comunicacao-titulo' }),
      ),
    ),
    secao(
      'Rede',
      Cable,
      escolhaUnica('rede_primaria', 'redePrimaria', 'Tipo de REDE PRIMÁRIA (MT)', REDES_PRIMARIAS, 'Digite o tipo de rede primária'),
      bitola(),
      escolhaUnica('rede_secundaria', 'redeSecundaria', 'Tipo de REDE SECUNDÁRIA', REDES_SECUNDARIAS, 'Digite o tipo de rede secundária'),
    ),
    secao(
      'Serviço',
      Wrench,
      campo('O que foi identificado em campo', texto('identificado', {}, true)),
      campo('O que é pra ser feito (SERVIÇO)', texto('servico', {}, true)),
      campo('Material necessário', texto('material', {}, true)),
    ),
    secao(
      'Texto do acionamento',
      FileText,
      h('details', { class: 'group' }, h('summary', { class: `${BTN_LINK} cursor-pointer` }, icon(ChevronDown, 'w-4 h-4 group-open:rotate-180'), 'Pré-visualizar texto'), previa),
    ),
    p.fotos.elemento,
    acoesFormulario({
      finalizar: 'Finalizar acionamento',
      validar,
      onFinalizar: p.onFinalizar,
      onCopiar: () => void copiarTexto(montarMensagem(a), 'Acionamento copiado.'),
      onLimpar: p.onLimpar,
    }),
  );

  atualizar();
  return form;
}
