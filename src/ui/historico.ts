import { Download, ExternalLink, Pencil, Share2, Trash2, type IconNode } from 'lucide';
import { registroLabel } from '../domain/format';
import type { Registro } from '../domain/types';
import { btn, type BtnTom, gradeBotoes, h, icon } from './dom';

/** O que dá para fazer com um acionamento do histórico. */
export type AcaoRegistro = 'download' | 'open' | 'share' | 'edit' | 'delete';

export interface HistoricoProps {
  /** Últimos acionamentos finalizados (o mais recente primeiro). */
  registros: readonly Registro[];
  canShare: boolean;
  /** Com o formulário preenchido, "Editar" (devolver o acionamento ao formulário) fica desativado. */
  formularioAberto: boolean;
  onAcao: (r: Registro, acao: AcaoRegistro) => void;
}

/**
 * Lista dos últimos acionamentos, cada um com Baixar, Abrir, Compartilhar, Editar e Excluir (grade de colunas iguais;
 * Excluir ocupa a linha), como as folhas do Ferracine Prod. Usada na janela do histórico (botão do topo) e na janela
 * "Acionamento finalizado".
 */
export function listaHistorico(p: HistoricoProps): HTMLElement {
  if (!p.registros.length) return h('p', { class: 'text-sm text-muted', 'data-lista': 'historico' }, 'Nenhum acionamento finalizado ainda. Eles aparecem aqui ao tocar em "Finalizar acionamento".');
  const botao = (r: Registro, acao: AcaoRegistro, tom: BtnTom, node: IconNode, texto: string, extra: Record<string, string | boolean> = {}) =>
    h('button', { type: 'button', class: btn(tom), onClick: () => p.onAcao(r, acao), ...extra }, icon(node), texto);
  return h(
    'div',
    { class: 'space-y-3', 'data-lista': 'historico' },
    p.registros.map((r) => {
      // Destrutiva, mas discreta: o destaque fica com "Baixar PDF"; confirma antes.
      const excluir = botao(r, 'delete', 'perigo', Trash2, 'Excluir');
      return h(
        'div',
        { class: 'space-y-2 border-t border-fg/10 pt-3 first:border-t-0 first:pt-0', 'data-testid': 'registro' },
        h(
          'p',
          { class: 'text-xs text-muted min-w-0 flex flex-wrap items-center gap-2' },
          registroLabel(r),
          !r.baixadaEm && h('span', { class: 'text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-500/15 text-danger-fg' }, 'PDF não baixado'),
        ),
        gradeBotoes(
          [
            botao(r, 'download', 'primary', Download, 'Baixar PDF'),
            botao(r, 'open', 'neutral', ExternalLink, 'Abrir PDF'),
            ...(p.canShare ? [botao(r, 'share', 'neutral', Share2, 'Compartilhar')] : []),
            botao(r, 'edit', 'neutral', Pencil, 'Editar', p.formularioAberto ? { disabled: true } : {}),
            excluir,
          ],
          new Set([excluir]),
        ),
      );
    }),
    p.formularioAberto && h('p', { class: 'text-xs text-muted' }, 'Para editar um acionamento finalizado, finalize ou limpe antes o formulário aberto.'),
  );
}
