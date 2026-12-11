/**
 * Ponte com o APK (android/: WebView + ErmitaBridge.kt). No navegador ela não existe e o app usa as APIs web.
 * Na WebView não há download de blob, `navigator.share` nem nova aba: o PDF (base64 com o tipo) e o envio ao
 * WhatsApp passam pelo Android (ErmitaBridge.kt). Métodos que devolvem texto: "" em caso de sucesso ou a mensagem de
 * erro para mostrar (saveFile: "salvo:<nome>" no sucesso).
 */
interface AndroidBridge {
  /** PDF em Downloads. Sucesso: "salvo:<nome com que ficou em Downloads>" (o Android pode acrescentar " (1)"); erro: a mensagem. */
  saveFile(base64: string, fileName: string, mime: string): string;
  /** Abre o PDF no leitor do celular. */
  openFile(base64: string, fileName: string, mime: string): string;
  /** Compartilhamento do Android com o PDF. */
  shareFile(base64: string, fileName: string, mime: string): string;
  /** Cor de fundo do tema (#rrggbb) e modo, para as barras de status e de navegação acompanharem o app. */
  setSystemBars(color: string, dark: boolean): void;
  /**
   * Baixa o APK da Release (só de github.com/.../releases/download/; `size` em bytes, 0 se desconhecido) e abre o
   * instalador. Volta na hora; o andamento chega pelo evento UPDATE_EVENT.
   */
  installUpdate(url: string, size: number): string;
  /** Abre um link https://wa.me/... (o Android abre o WhatsApp com o texto pronto). */
  abrirWhatsApp(url: string): string;
  /** Fotos (JSON com a lista de JPEGs em base64) + texto para o WhatsApp, pelo compartilhamento do Android. */
  enviarFotos(texto: string, fotosJson: string): string;
  /**
   * Foto da câmera que chegou depois de o Android reabrir o app (ninguém esperava a resposta): JPEG em base64, ou ""
   * se não houver. Entregue uma vez só.
   */
  fotoPendente(): string;
}

/** Evento disparado pelo Updater.kt (via MainActivity) com o andamento da atualização. */
export const UPDATE_EVENT = 'ermita-update';

/** Evento disparado pela MainActivity quando há foto pendente da câmera (ver `fotoPendente`). */
export const FOTO_PENDENTE_EVENT = 'ermita-foto-pendente';

export interface UpdateStatus {
  status: 'permission' | 'installing' | 'error';
  message?: string;
}

declare global {
  interface Window {
    ErmitaAndroid?: AndroidBridge;
    /** Chamada pelo voltar do Android (MainActivity) antes de navegar: true = o app tratou (fechou uma janela). */
    ermitaBack?: () => boolean;
  }
}

export const androidBridge: AndroidBridge | undefined = window.ErmitaAndroid;

/** Prefixo da resposta de sucesso de `saveFile` (RegrasArquivo.kt, SALVO). */
export const SAVED_PREFIX = 'salvo:';

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000; // evita estourar a pilha do String.fromCharCode em fotos grandes
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

export function base64ParaBlob(base64: string, type: string): Blob {
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type });
}
