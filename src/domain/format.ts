import type { Registro } from 'kit-campo/registros';
import { dataHoraBR, numeroOuSN, plural } from 'kit-campo/texto';
import type { Acionamento } from './formulario';

/** Como um acionamento aparece no histórico: "Ocorrência 1200008 · 11/12/2026 11:31 · 2 fotos". */
export function registroLabel(r: Registro<Acionamento>): string {
  return [`Ocorrência ${numeroOuSN(r.dados.ocorrencia)}`, dataHoraBR(new Date(r.finalizadoEm)), plural(r.fotos, 'foto', 'fotos')].join(' · ');
}
