/**
 * Copia `texto` para a área de transferência. A API moderna precisa de contexto seguro (https, localhost e a WebView
 * do APK); fora dele (teste pela rede local) cai no `execCommand('copy')` de um campo escondido.
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return copiarPorCampo(texto);
  }
}

function copiarPorCampo(texto: string): boolean {
  const foco = document.activeElement;
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.setAttribute('readonly', '');
  campo.style.position = 'fixed';
  campo.style.top = '0';
  campo.style.opacity = '0';
  document.body.append(campo);
  campo.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    campo.remove();
    if (foco instanceof HTMLElement) foco.focus({ preventScroll: true });
  }
}
