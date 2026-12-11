import type { Registro } from './types';

/** Dois dígitos: 7 → "07". */
export const dois = (n: number): string => String(n).padStart(2, '0');

/** "11/12/2026 11:31" (hora do aparelho). */
export function dataHoraBR(d: Date): string {
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

/** "1 foto" / "2 fotos". */
export function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

/** Ocorrência para mostrar: o número digitado, ou "S/N". */
export function ocorrenciaLabel(ocorrencia: string): string {
  return ocorrencia.trim() || 'S/N';
}

/** Como um acionamento aparece no histórico e nas confirmações: "Ocorrência 1200008 · 11/12/2026 11:31 · 2 fotos". */
export function registroLabel(r: Registro): string {
  return [`Ocorrência ${ocorrenciaLabel(r.dados.ocorrencia)}`, dataHoraBR(new Date(r.finalizadoEm)), plural(r.fotos, 'foto', 'fotos')].join(' · ');
}
