import { Cable, ChevronDown, CircleCheck, ClipboardPaste, CircleMinus, CircleX, ClipboardList, FileText, type IconNode, ListChecks, TriangleAlert, Wrench } from 'lucide';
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
} from './domain/formulario';
import { folhaServe, usarFolha } from './domain/folha';
import { montarMensagem } from './domain/mensagem';
import { camposFaltando } from './domain/validacao';
import { acoesFormulario } from 'kit-campo/acoes';
import type { TelaProps } from 'kit-campo/app-registros';
import { copiarTexto } from 'kit-campo/copiar';
import { BTN_CHOICE, BTN_LINK, btn, byId, ESCOLHA_NAO, gradeBotoes, h, icon, marcarEscolha, marcarFaltando, PAINEL, secao } from 'kit-campo/dom';
import { showToast } from 'kit-campo/feedback';
import { lerTurno } from 'kit-campo/turno';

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

/**
 * A tela do acionamento: o formulário (montado a partir de domain/formulario.ts), as fotos, a prévia da mensagem e as
 * ações no fim. Cada alteração atualiza o estado, a prévia e o rascunho gravado, sem redesenhar (o foco e o teclado
 * ficam). Os ids dos campos são os do modelo original (o e2e compara as duas mensagens).
 */
export function acionamentoScreen(p: TelaProps<Acionamento>): HTMLElement {
  const a: Acionamento = structuredClone(p.inicial);
  /** Campos "Outro" e quando cada um aparece. */
  const outros: { el: HTMLElement; visivel: () => boolean }[] = [];
  /** Campos de texto, para o "Usar dados da Folha" mostrar o que preencheu. */
  const textos: Partial<Record<ChaveTexto, HTMLInputElement | HTMLTextAreaElement>> = {};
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

  /** Campo "Outro": aparece só com a opção OUTRO escolhida; o texto fica guardado mesmo escondido. */
  function campoOutro(chave: ChaveEscolha, id: string, placeholder: string): HTMLInputElement {
    const el = h('input', { type: 'text', id, class: 'field', placeholder, 'aria-label': placeholder, value: a[chave].outro });
    el.addEventListener('input', () => {
      a[chave] = { ...a[chave], outro: el.value };
      mudou();
    });
    outros.push({ el, visivel: () => a[chave].opcao === OUTRO });
    return el;
  }

  /** Botões de um grupo de escolha: `aoTocar` muda o estado, `marcado` diz o que pintar. */
  function opcoes(nome: string, lista: readonly Opcao[], marcado: (valor: string) => boolean, aoTocar: (valor: string) => void): HTMLButtonElement[] {
    const pintar = () => {
      for (const [i, o] of lista.entries()) marcarEscolha(botoes[i]!, marcado(o.valor), o.marcada);
    };
    const botoes = lista.map((o) =>
      h(
        'button',
        {
          type: 'button',
          class: `${BTN_CHOICE} min-h-14 px-2 text-sm leading-tight`,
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
        a[chave] = a[chave].includes(v) ? a[chave].filter((x) => x !== v) : [...a[chave], v];
      }),
    );

  /** Escolha única com "Outro" (acesso, redes). O `id` do grupo é o do modelo (o acesso é marcado se faltar). */
  function escolhaUnica(id: string, chave: Exclude<ChaveEscolha, 'bitola'>, titulo: string, lista: readonly string[], placeholder: string): HTMLElement {
    const botoes = opcoes(id, [...opcoesDe(lista), { valor: OUTRO, rotulo: 'Outro' }], (v) => a[chave].opcao === v, (v) => {
      a[chave] = { ...a[chave], opcao: v } satisfies Escolha;
    });
    return h('div', { class: 'flex flex-col gap-3' }, tituloGrupo(`${id}-titulo`, titulo), grupo(id, { 'aria-labelledby': `${id}-titulo` }, botoes), campoOutro(chave, `${id}_outro`, placeholder));
  }

  const tituloGrupo = (id: string, titulo: string) => h('p', { class: 'lbl', id }, titulo);

  /** Campo com o rótulo em cima (e, embaixo, o que vier junto). */
  const campo = (titulo: string, el: HTMLElement, ...resto: HTMLElement[]) => h('div', { class: 'flex flex-col gap-2' }, h('label', { class: 'lbl', for: el.id }, titulo), el, ...resto);

  function texto(chave: ChaveTexto, attrs: Record<string, string> = {}, longo = false): HTMLInputElement | HTMLTextAreaElement {
    const el = longo ? h('textarea', { id: chave, class: 'field', ...attrs }) : h('input', { type: 'text', id: chave, class: 'field', ...attrs });
    el.value = a[chave];
    textos[chave] = el;
    el.addEventListener('input', () => {
      a[chave] = el.value;
      mudou();
    });
    return el;
  }

  function seletorBitola(): HTMLSelectElement {
    const el = h(
      'select',
      { id: 'bitola', class: 'field' },
      h('option', { value: '' }, 'Selecione…'),
      BITOLAS.map((b) => h('option', { value: b }, b)),
      h('option', { value: OUTRO }, 'Outra (digitar)'),
    );
    el.value = a.bitola.opcao;
    el.addEventListener('change', () => {
      a.bitola = { ...a.bitola, opcao: el.value };
      mudou();
    });
    return el;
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
    const faltam = camposFaltando(a);
    for (const id of faltam) marcarFaltando(byId(id));
    const primeiro = faltam[0];
    if (!primeiro) return true;
    byId(primeiro).scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast('Preencha os campos obrigatórios (*)', 'warning');
    return false;
  }

  /** Só no hub, com a Folha aberta antes: preenche o que está vazio com a equipe e a ocorrência do turno. */
  function botaoFolha(): HTMLElement[] {
    if (!folhaServe(lerTurno())) return [];
    const usar = (): void => {
      const turno = lerTurno();
      if (!turno) return;
      const { a: novo, usados } = usarFolha(a, turno);
      if (!usados.length) {
        showToast('Nada a preencher: esses campos já estão preenchidos ou a Folha não tem ocorrência.', 'info');
        return;
      }
      Object.assign(a, novo);
      for (const [chave, el] of Object.entries(textos)) {
        if (el.value === a[chave as ChaveTexto]) continue;
        el.value = a[chave as ChaveTexto];
        el.dispatchEvent(new Event('change')); // tira a marca de campo faltando
      }
      mudou();
      showToast(`Da Folha: ${usados.join(', ')}.`, 'success');
    };
    return [h('button', { type: 'button', id: 'btn-usar-folha', class: `${btn('outline')} w-full`, onClick: usar }, icon(ClipboardPaste, 'w-5 h-5'), 'Usar dados da Folha')];
  }

  // --- Formulário ----------------------------------------------------------------------------------------------

  const form = h(
    'form',
    { id: 'f', class: 'space-y-6', autocomplete: 'off', novalidate: true, onSubmit: (e) => e.preventDefault() },
    secao('Tipo de caso', TriangleAlert, varias('caso', 'casos', CASOS, { 'aria-label': 'Tipo de caso' }), h('p', { class: DICA }, 'Pode marcar mais de um.')),
    secao('Em todos os casos confirmar', ListChecks, h('div', { id: 'perguntas', class: 'space-y-4' }, perguntas())),
    secao(
      'Dados do serviço',
      ClipboardList,
      ...botaoFolha(),
      campo('Número da Ocorrência *', texto('ocorrencia', { inputmode: 'numeric', 'aria-required': 'true' })),
      campo('Equipe *', texto('equipe', { 'aria-required': 'true' })),
      campo('Endereço do local do serviço / como chegar lá *', texto('endereco', { 'aria-required': 'true' }, true)),
      escolhaUnica('acesso', 'acesso', 'Condição de ACESSO ao local do serviço *', ACESSOS, 'Descreva a condição de acesso'),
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
      campo('BITOLA da rede primária identificada no local', seletorBitola(), campoOutro('bitola', 'bitola_outro', 'Digite a bitola')),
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
      h('details', { class: 'group' }, h('summary', { class: `${BTN_LINK} cursor-pointer` }, icon(ChevronDown, 'w-4 h-4 group-open:rotate-180'), 'Ver o texto que o Copiar leva'), previa),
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
