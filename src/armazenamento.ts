/**
 * localStorage protegido: bloqueado, cheio ou ausente, o app continua funcionando (só não guarda o que vale até
 * fechar). Rascunho, tema e controle do atualizador passam por aqui.
 */
export function lerLocal(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

/** `null` apaga a chave. */
export function gravarLocal(chave: string, valor: string | null): void {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    // sem armazenamento: nada a guardar
  }
}
