import { X } from 'lucide';
import { btn, byId, h, icon, type TomAcao } from './dom';

let escondeAviso: ReturnType<typeof setTimeout> | undefined;

/** Aviso rápido embaixo da tela, acima da barra de ações (como no modelo original): some sozinho em 2,6 s. */
export function toast(texto: string): void {
  const el = byId('toast');
  el.textContent = texto;
  el.classList.add('show');
  clearTimeout(escondeAviso);
  escondeAviso = setTimeout(() => el.classList.remove('show'), 2600);
}

export interface ModalAction {
  label: string;
  variant: TomAcao;
  onClick: () => void;
}

let lastFocus: Element | null = null;

export function openModal(title: string, body: Node, actions: ModalAction[]): void {
  lastFocus = document.activeElement;
  const modal = byId('modal');
  const close = h('button', { type: 'button', class: `${btn('fechar', 'icon')} -my-2 -mr-2`, 'aria-label': 'Fechar janela', onClick: closeModal }, icon(X, 'w-5 h-5'));
  // Ações uma embaixo da outra na largura toda; a de confirmar fica embaixo, perto do polegar.
  const buttons = actions.map((a) => h('button', { type: 'button', class: `${btn(a.variant)} w-full`, onClick: a.onClick }, a.label));
  modal.replaceChildren(
    h(
      'div',
      { class: 'janela bg-card rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-fg/10', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-title' },
      h('div', { class: 'janela-titulo px-6 py-4 flex justify-between items-center gap-3 border-b border-fg/10' }, h('h2', { id: 'modal-title', class: 'font-bold text-lg text-fg' }, title), close),
      h('div', { class: 'p-6 max-h-[70vh] overflow-y-auto text-sm text-fg space-y-3' }, body),
      h('div', { class: 'janela-rodape bg-fg/5 px-6 py-4 border-t border-fg/10 grid grid-cols-1 gap-3' }, buttons),
    ),
  );
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  (buttons[0] ?? close).focus(); // a primeira ação: Cancelar nas confirmações (um Enter por engano não apaga nada)
}

export function isModalOpen(): boolean {
  return !byId('modal').classList.contains('hidden');
}

export function closeModal(): void {
  const modal = byId('modal');
  if (modal.classList.contains('hidden')) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  modal.replaceChildren();
  if (lastFocus instanceof HTMLElement) lastFocus.focus();
}

/** Pergunta antes de uma ação; começa com o foco em Cancelar. */
export function confirmModal(title: string, body: string, confirm: Omit<ModalAction, 'onClick'>, onConfirm: () => void): void {
  openModal(title, h('p', null, body), [
    { label: 'Cancelar', variant: 'neutral', onClick: closeModal },
    { ...confirm, onClick: () => { closeModal(); onConfirm(); } },
  ]);
}
