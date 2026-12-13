import type { Registro } from 'kit-campo/registros';
import { dataHoraBR, plural } from 'kit-campo/texto';
import type { Acionamento } from './formulario';

/** Ocorrência para mostrar: o número digitado, ou "S/N". */
export function ocorrenciaLabel(ocorrencia: string): string {
  return ocorrencia.trim() || 'S/N';
}

/** Como um acionamento aparece no histórico: "Ocorrência 1200008 · 11/12/2026 11:31 · 2 fotos". */
export function registroLabel(r: Registro<Acionamento>): string {
  return [`Ocorrência ${ocorrenciaLabel(r.dados.ocorrencia)}`, dataHoraBR(new Date(r.finalizadoEm)), plural(r.fotos, 'foto', 'fotos')].join(' · ');
}
