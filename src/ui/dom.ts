import { createElement, type IconNode } from 'lucide';

type Child = Node | string | number | null | undefined | false;
type Children = Child | Child[];
type Handler = (ev: Event) => void;
type Props = Record<string, string | number | boolean | Handler | null | undefined>;

/**
 * Cria um elemento com atributos, eventos (`onClick`, `onInput`...) e filhos.
 * Texto entra sempre como nó de texto: dados do usuário nunca são interpretados como HTML.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...children: Children[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'class') {
      el.className = String(value);
    } else if (key === 'value') {
      (el as HTMLInputElement).value = String(value);
    } else {
      el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'object' ? child : String(child));
  }
  return el;
}

export function icon(node: IconNode, cls = 'w-4 h-4'): SVGElement {
  return createElement(node, { class: cls, 'aria-hidden': 'true' });
}

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não encontrado`);
  return el as T;
}

/**
 * Campo obrigatório que falta: fica marcado (`.faltando`, styles.css, e `aria-invalid`) até a pessoa mexer nele
 * (digitar ou escolher). Serve para campo e para grupo de opções.
 */
export function marcarFaltando(el: HTMLElement): void {
  if (el.classList.contains('faltando')) return;
  el.classList.add('faltando');
  el.setAttribute('aria-invalid', 'true');
  const limpa = () => {
    desmarcarFaltando(el);
    el.removeEventListener('input', limpa);
    el.removeEventListener('change', limpa);
  };
  el.addEventListener('input', limpa);
  el.addEventListener('change', limpa);
}

export function desmarcarFaltando(el: Element): void {
  el.classList.remove('faltando');
  el.removeAttribute('aria-invalid');
}

/**
 * Padrão dos botões: um jeito só de estilizar (os temas trocam o acabamento pelos ganchos `btn`, `btn-moldura` e
 * `btn-<tom>`, sem mudar as telas). Área de toque mínima de 44 px (luva, sol, celular numa mão só).
 */
const BTN_BASE = 'btn inline-flex items-center justify-center gap-2 rounded-xl leading-tight text-center transition-colors active:scale-[0.98] disabled:opacity-60';
const BTN_TAMANHO = {
  /** Barra de ações de baixo (Limpar, Copiar, Enviar WhatsApp), como no modelo original. */
  barra: 'min-h-12 px-3 py-3.5 text-base font-bold',
  md: 'min-h-12 px-4 py-2 text-sm font-bold',
  icon: 'size-11 shrink-0',
} as const;
const SEM_MOLDURA = 'text-muted hover:bg-fg/10 hover:text-fg';
const BTN_TOM = {
  primary: 'bg-brand-600 hover:bg-brand-700 text-white',
  neutral: 'bg-neutro hover:bg-neutro-forte text-fg',
  danger: 'bg-danger-600 hover:bg-danger-700 text-white',
  /** Destrutiva, mas discreta (Limpar): fundo neutro e texto vermelho; confirma antes. */
  perigo: 'bg-neutro hover:bg-neutro-forte text-danger-fg',
  /**
   * Enviar WhatsApp: o verde do WhatsApp em todos os temas modernos. `btn-primary` = papel de ação principal (os
   * temas Windows o desenham como o botão padrão do sistema).
   */
  whatsapp: 'btn-primary bg-wa active:bg-wa-forte text-white',
  /** Tirar foto / Anexar da galeria: tracejado, como no modelo original. */
  foto: 'bg-chip text-brand-fg border border-dashed border-brand-600',
  /** Botões da faixa do topo (tema, claro/escuro): sobre a cor da faixa. */
  topo: 'bg-topo-btn text-topo-fg border border-topo-btn-borda',
  ghost: SEM_MOLDURA,
  /** X das janelas: gancho próprio (`btn-fechar`) para os temas Windows o desenharem como botão da barra de título. */
  fechar: SEM_MOLDURA,
} as const;
type BtnTom = keyof typeof BTN_TOM;
/** Tons das ações de uma janela. */
export type TomAcao = 'primary' | 'neutral' | 'danger';

export function btn(tom: BtnTom, tamanho: keyof typeof BTN_TAMANHO = 'md'): string {
  const familia = BTN_TOM[tom] === SEM_MOLDURA ? '' : ' btn-moldura';
  return `${BTN_BASE}${familia} btn-${tom} ${BTN_TAMANHO[tamanho]} ${BTN_TOM[tom]}`;
}

/** Link de ação ("Procurar atualização"): texto pequeno, mas com 44 px de toque. */
export const BTN_LINK = 'inline-flex items-center gap-1.5 min-h-11 text-xs font-bold text-brand-fg hover:underline whitespace-nowrap';

/** Escolha entre opções (Claro/Escuro na janela de temas): cor conforme o estado (`marcarEscolha`). */
export const BTN_CHOICE = 'escolha flex items-center justify-center gap-2 rounded-xl border-2 font-extrabold transition-all';
const ESCOLHA_ON = 'border-brand bg-brand-600 text-white';
export const ESCOLHA_OFF = 'border-fg/15 bg-fg/5 text-fg';

export function marcarEscolha(b: HTMLElement, on: boolean): void {
  b.setAttribute('aria-pressed', String(on));
  for (const c of ESCOLHA_ON.split(' ')) b.classList.toggle(c, on);
  for (const c of ESCOLHA_OFF.split(' ')) b.classList.toggle(c, !on);
}

/** Item de uma lista de opções numa janela (a lista de temas): `aria-pressed` marca o escolhido (OPCAO_ON). */
export const BTN_OPCAO = 'opcao flex items-center gap-3 rounded-xl border-2 transition-all';
export const OPCAO_ON = 'border-brand bg-brand/10 text-fg';

/** Botão da faixa do topo no lugar reservado no index.html (o `<span>` com o id já guarda o espaço). */
export function botaoDoTopo(slot: HTMLElement, node: IconNode, rotulo: string, onClick: () => void): HTMLButtonElement {
  const button = h('button', { type: 'button', id: slot.id, class: btn('topo', 'icon'), 'aria-label': rotulo, title: rotulo, onClick }, icon(node, 'w-5 h-5'));
  slot.replaceWith(button);
  return button;
}
