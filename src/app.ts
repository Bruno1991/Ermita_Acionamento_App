import { History } from 'lucide';
import { copiarTexto } from './copiar';
import { ocorrenciaLabel, registroLabel } from './domain/format';
import { estaVazio, type Acionamento } from './domain/formulario';
import { montarMensagem } from './domain/mensagem';
import { nomeArquivoPdf } from './domain/relatorio';
import type { AppData, Registro } from './domain/types';
import { linkWhatsApp } from './domain/whatsapp';
import type { Gravacao } from './espelho';
import { copiarFotos, GRUPO_ATUAL, limparFotos, listarFotos, manterSoGrupos, moverFotos } from './fotos';
import { novoId } from './id';
import { jpegParaPdf } from './imagem';
import { androidBridge, blobToBase64, SAVED_PREFIX } from './platform';
import { finalizarDados, type KeyValueStore, limparDados, loadData, reabrirDados, removerRegistro, saiAoFinalizar, saveData } from './storage';
import { acionamentoScreen } from './ui/acionamento-screen';
import { botaoDoTopo, byId, CALLOUT, h, pausarToques } from './ui/dom';
import { closeModal, confirmModal, EVENTO_JANELA, isModalOpen, openModal, showToast } from './ui/feedback';
import { type AcaoRegistro, type HistoricoProps, listaHistorico } from './ui/historico';

type PdfModule = typeof import('./pdf');
type FotoPdf = import('./pdf').FotoPdf;
/** PDF pronto: baixar, abrir e compartilhar reaproveitam o mesmo Blob (e, no APK, o base64). */
type Arquivo = { blob: Blob; fileName: string; mime: string; base64?: string };
const PDF_MIME = 'application/pdf';

function canShareFiles(): boolean {
  if (androidBridge) return true; // no APK, o compartilhamento é o do Android
  try {
    const probe = new File([''], 'x.pdf', { type: PDF_MIME });
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

// --- PDF (como no Ferracine Prod) ---------------------------------------------------------------------------
// jsPDF (~450 KB) só é carregado ao abrir o histórico, que o pré-carrega: Abrir/Compartilhar agem logo após o toque.

let pdfModule: PdfModule | null = null;
let pdfModuleLoading: Promise<PdfModule> | null = null;

function loadPdfModule(): Promise<PdfModule> {
  pdfModuleLoading ??= import('./pdf').then(
    (mod) => (pdfModule = mod),
    (error: unknown) => {
      pdfModuleLoading = null; // falhou na 1ª vez: o próximo toque tenta de novo
      throw error;
    },
  );
  return pdfModuleLoading;
}

/**
 * Último PDF montado: baixar, abrir e compartilhar o mesmo acionamento não remonta o jsPDF nem relê as fotos. Só um
 * (com 30 fotos o PDF e o base64 passam de 25 MB: guardar um por acionamento pesaria na WebView).
 */
let pdfMemo: { r: Registro; pdf: Arquivo } | null = null;

async function buildPdf(r: Registro): Promise<Arquivo> {
  if (pdfMemo?.r === r) return pdfMemo.pdf;
  const [mod, blobs] = await Promise.all([pdfModule ?? loadPdfModule(), listarFotos(r.id)]);
  const fotos: FotoPdf[] = [];
  for (const f of blobs) {
    // Uma de cada vez: cada foto aberta ocupa ~8 MB de imagem decodificada.
    const foto = await jpegParaPdf(f.blob);
    if (foto) fotos.push(foto);
  }
  const doc = mod.buildAcionamentoPdf(r.dados, fotos, new Date());
  const pdf = { blob: doc.output('blob'), fileName: nomeArquivoPdf(r.finalizadoEm), mime: PDF_MIME };
  pdfMemo = { r, pdf };
  return pdf;
}

/** No APK, entrega o arquivo ao código nativo: null = sem a ponte (navegador); senão, se deu certo. */
async function viaAndroid(action: 'saveFile' | 'openFile' | 'shareFile', arquivo: Arquivo): Promise<boolean | null> {
  if (!androidBridge) return null;
  arquivo.base64 ??= await blobToBase64(arquivo.blob);
  const r = androidBridge[action](arquivo.base64, arquivo.fileName, arquivo.mime);
  // saveFile: "salvo:<nome que ficou em Downloads>"; os outros: "" quando dá certo. Senão, a mensagem de erro.
  if (r.startsWith(SAVED_PREFIX)) showToast(`Salvo em Downloads: ${r.slice(SAVED_PREFIX.length)}`, 'success');
  else if (r) showToast(r, 'error');
  return !r || r.startsWith(SAVED_PREFIX);
}

/** Devolvem true quando o PDF saiu (baixado/compartilhado). */
async function downloadFile(pdf: Arquivo): Promise<boolean> {
  const nativo = await viaAndroid('saveFile', pdf);
  if (nativo !== null) return nativo;
  const url = URL.createObjectURL(pdf.blob);
  const a = h('a', { href: url, download: pdf.fileName, class: 'hidden' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

async function openFile(pdf: Arquivo): Promise<boolean> {
  const nativo = await viaAndroid('openFile', pdf);
  if (nativo !== null) return nativo;
  const url = URL.createObjectURL(pdf.blob);
  const aberto = !!window.open(url, '_blank');
  if (!aberto) showToast('O navegador bloqueou a abertura. Use "Baixar PDF" ou "Compartilhar".', 'warning');
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
  return aberto;
}

async function shareFile(pdf: Arquivo): Promise<boolean> {
  const nativo = await viaAndroid('shareFile', pdf);
  if (nativo !== null) return nativo;
  try {
    const file = new File([pdf.blob], pdf.fileName, { type: pdf.mime });
    await navigator.share({ files: [file], title: pdf.fileName });
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false; // usuário fechou o compartilhamento
    console.error('Erro ao compartilhar PDF:', error);
    showToast('Não foi possível compartilhar. Use "Baixar PDF".', 'warning');
    return false;
  }
}

/**
 * Controlador do app (o mesmo desenho do Ferracine Prod): o estado (`AppData`, storage.ts), a tela do acionamento e o
 * histórico (botão do topo). Toda mutação passa por `update()`, que grava e redesenha; o que a tela digita passa por
 * `touch()`, que só grava (o foco e o teclado ficam).
 */
export function startApp(root: HTMLElement, barra: HTMLElement, store: KeyValueStore, espelho: Gravacao | null): void {
  const data: AppData = loadData(store, espelho);
  /** Abortado ao redesenhar a tela: o que ela deixou em andamento (anexar fotos) não volta. */
  let tela = new AbortController();
  /** Fotos no formulário aberto (a tela avisa): "Editar" do histórico só com o formulário vazio. */
  let fotosNoFormulario = 0;
  const shareSupported = canShareFiles();
  let saveFailed = false;
  /**
   * Finalizar, Editar ou Limpar em andamento (esperam o IndexedDB): um segundo toque nesse meio-tempo não repete a ação
   * (um "Finalizar" duplo guardaria o formulário já em branco e empurraria o mais antigo para fora do histórico).
   */
  let ocupado = false;

  async function exclusivo(acao: () => Promise<void>): Promise<void> {
    if (ocupado) return;
    ocupado = true;
    try {
      await acao();
    } finally {
      ocupado = false;
    }
  }

  /**
   * Grava no aparelho e avisa se falhar. `quiet`: gravação automática do rascunho a cada tecla, que avisa só na
   * primeira falha seguida (senão seria um aviso por letra); ações do usuário (finalizar, excluir...) avisam sempre.
   */
  function persist(quiet = false): boolean {
    const ok = saveData(store, data);
    if (!ok && !(quiet && saveFailed)) showToast('Não foi possível salvar no aparelho. Libere espaço e não feche o app.', 'error');
    saveFailed = !ok;
    return ok;
  }

  /** Devolve se gravou no aparelho. */
  function update(mutate: (d: AppData) => void, rerender = true): boolean {
    mutate(data);
    const ok = persist();
    if (rerender) render();
    return ok;
  }

  /** Alteração na tela: grava o rascunho sem redesenhar (a tela guarda o próprio estado). */
  function touch(mutate: (d: AppData) => void): void {
    mutate(data);
    persist(true);
  }

  function render(): void {
    tela.abort();
    tela = new AbortController();
    byId('badge-status').textContent = data.reaberta ? `Corrigindo ocorrência ${ocorrenciaLabel(data.reaberta.dados.ocorrencia)}` : 'Novo acionamento';
    root.replaceChildren(
      acionamentoScreen({
        inicial: data.rascunho,
        reaberta: data.reaberta,
        barra,
        onChange: (a) => touch((d) => { d.rascunho = a; }),
        onFotos: (n) => (fotosNoFormulario = n),
        onLimpar: limpar,
        onCopiar: copiar,
        onEnviar: enviar,
        onFinalizar: finalizar,
        signal: tela.signal,
      }),
    );
  }

  // --- Ações do formulário ---------------------------------------------------------------------------------

  async function copiar(a: Readonly<Acionamento>): Promise<void> {
    if (await copiarTexto(montarMensagem(a))) showToast('Texto copiado!', 'success');
    else showToast('Não foi possível copiar', 'error');
  }

  /** Texto (e fotos) para o WhatsApp, como no modelo original. */
  async function enviar(a: Readonly<Acionamento>, fotos: readonly Blob[], botao: HTMLButtonElement): Promise<void> {
    const msg = montarMensagem(a);
    if (fotos.length) {
      botao.disabled = true; // preparar as fotos leva um instante: evita o segundo toque mandar duas vezes
      try {
        if (await enviarComFotos(msg, fotos)) return;
      } finally {
        botao.disabled = false;
      }
    }
    const url = linkWhatsApp(msg, a.fone);
    if (androidBridge) {
      const erro = androidBridge.abrirWhatsApp(url);
      if (erro) showToast(erro, 'error');
    } else {
      window.open(url, '_blank');
    }
  }

  /**
   * Fotos e texto juntos pelo compartilhamento (o texto também vai para a área de transferência: se o app não o
   * levar, é só colar). true = resolvido aqui; false = segue só com o texto pelo link do WhatsApp.
   */
  async function enviarComFotos(msg: string, fotos: readonly Blob[]): Promise<boolean> {
    if (androidBridge) {
      await copiarTexto(msg);
      const base64 = await Promise.all(fotos.map((f) => blobToBase64(f)));
      const erro = androidBridge.enviarFotos(msg, JSON.stringify(base64));
      if (erro) showToast(erro, 'error');
      else showToast('Escolha o contato ou grupo no WhatsApp. O texto também foi copiado.', 'info');
      return true;
    }
    const files = fotos.map((f, i) => new File([f], `foto-${i + 1}.jpg`, { type: 'image/jpeg' }));
    if (navigator.canShare?.({ files })) {
      await copiarTexto(msg);
      try {
        await navigator.share({ files, text: msg });
        showToast('Escolha o WhatsApp. O texto também foi copiado.', 'info');
      } catch (e) {
        if ((e as Error).name !== 'AbortError') showToast('Não foi possível compartilhar as fotos.', 'error');
      }
      return true;
    }
    showToast('Este navegador não envia fotos direto. Anexe as fotos no WhatsApp.', 'warning');
    return false;
  }

  /** "Limpar": o formulário volta em branco (com o número do WhatsApp); a correção de um acionamento é descartada. */
  function limpar(): void {
    const reaberta = data.reaberta;
    const t = reaberta
      ? {
          titulo: 'Descartar a correção',
          texto: `Descartar a correção? O acionamento da ocorrência ${ocorrenciaLabel(reaberta.dados.ocorrencia)} volta ao histórico como estava antes de você tocar em "Editar".`,
          ok: 'Descartar correção',
          cancelar: 'Continuar corrigindo',
        }
      : { titulo: 'Limpar formulário', texto: 'Limpar todas as respostas?', ok: 'Limpar', cancelar: 'Cancelar' };
    confirmModal(t.titulo, t.texto, { label: t.ok, variant: 'danger' }, () => void exclusivo(() => limparAgora(reaberta)), t.cancelar);
  }

  async function limparAgora(reaberta: Registro | null): Promise<void> {
    tela.abort(); // foto sendo anexada agora não entra no formulário limpo
    try {
      await limparFotos(GRUPO_ATUAL);
    } catch {
      render(); // nada foi limpo: o formulário e as fotos continuam
      showToast('Não foi possível apagar as fotos no aparelho. Tente de novo.', 'error');
      return;
    }
    update(limparDados); // redesenha: o formulário volta sem as marcas de obrigatório
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (reaberta) showToast('Correção descartada: o acionamento voltou ao histórico.', 'info');
  }

  /**
   * "Finalizar acionamento" (obrigatórios já conferidos pela tela): vai para o topo do histórico, com as fotos, e o
   * formulário volta em branco. Pergunta antes só se um acionamento ainda não baixado for sair do histórico.
   */
  function finalizar(): void {
    if (ocupado) return;
    const sai = saiAoFinalizar(data);
    if (!sai || sai.baixadaEm) {
      void exclusivo(finalizarAgora);
      return;
    }
    confirmModal(
      'Conferir antes de finalizar',
      h('div', { class: CALLOUT.danger }, `O PDF do acionamento ${registroLabel(sai)} não foi baixado e ele sai do histórico ao finalizar: baixe antes, se precisar.`),
      { label: 'Finalizar mesmo assim', variant: 'accent' },
      () => void exclusivo(finalizarAgora),
      'Voltar',
    );
  }

  /**
   * Grava o estado ANTES de mover as fotos: se o Android matar o app no meio, as fotos continuam no formulário (não
   * ficam num grupo que nenhum acionamento conhece, que a abertura apagaria).
   */
  async function finalizarAgora(): Promise<void> {
    if (estaVazio(data.rascunho)) return; // já finalizado (a tela ainda não tinha sido redesenhada)
    const id = novoId();
    tela.abort(); // nada mais entra no formulário que está saindo
    let semFotos: string[] = [];
    const salvou = update((d) => (semFotos = finalizarDados(d, id, new Date().toISOString(), fotosNoFormulario)), false);
    try {
      await moverFotos(GRUPO_ATUAL, id);
    } catch {
      showToast('Não foi possível guardar as fotos do acionamento no aparelho. Libere espaço: elas continuam no formulário.', 'error');
    }
    render();
    // Só apaga as fotos do que saiu do histórico se o estado novo foi gravado (senão o antigo ainda conta com elas).
    if (salvou) for (const grupo of semFotos) void limparFotos(grupo).catch(() => undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    pausarToques(); // o dedo ainda no "Finalizar" não toca na janela que abre embaixo dele
    abrirHistorico(data.historico[0]); // o recém-finalizado (pushRegistro põe no topo)
    if (salvou) showToast('Acionamento finalizado e salvo no aparelho. O PDF pode ser baixado quando quiser.', 'success');
  }

  // --- Histórico ------------------------------------------------------------------------------------------

  /** Acionamentos sendo entregues agora: toque duplo na mesma entrega uma vez só; os outros seguem livres. */
  const delivering = new Set<Registro>();

  /** Baixa, abre ou compartilha o PDF de um acionamento. */
  async function deliver(r: Registro, mode: 'download' | 'open' | 'share'): Promise<void> {
    if (delivering.has(r)) return;
    delivering.add(r);
    try {
      const pdf = await buildPdf(r);
      const saiu = await { download: downloadFile, open: openFile, share: shareFile }[mode](pdf);
      // Só "Baixar" tira o "PDF não baixado": o Android não confirma o compartilhamento e abrir é só para ver.
      if (saiu && mode === 'download' && !r.baixadaEm) {
        update(() => {
          r.baixadaEm = new Date().toISOString();
        }, false);
        atualizarListaHistorico();
      }
    } catch (error) {
      console.error('Erro ao gerar o PDF:', error);
      showToast('Não foi possível gerar o PDF.', 'error');
    } finally {
      delivering.delete(r);
    }
  }

  /** "Editar" só com o formulário vazio e sem outra correção em andamento (ela se perderia). */
  const formularioAberto = (): boolean => data.reaberta !== null || !estaVazio(data.rascunho) || fotosNoFormulario > 0;

  /** Janela aberta por último: o histórico (todos) ou "Acionamento finalizado" (só o que acabou de finalizar). */
  let janela: 'historico' | Registro = 'historico';

  const registrosDaJanela = (j: typeof janela): readonly Registro[] => (j === 'historico' ? data.historico : data.historico.filter((r) => r === j));

  function historicoProps(registros: readonly Registro[]): HistoricoProps {
    return { registros, canShare: shareSupported, formularioAberto: formularioAberto(), onAcao: acaoRegistro };
  }

  /** Janela com acionamentos e as ações de cada um (Baixar, Abrir, Compartilhar, Editar, Excluir). */
  function abrirHistorico(j: typeof janela = 'historico'): void {
    void loadPdfModule().catch(() => undefined); // Abrir/Compartilhar logo após o toque precisam do gerador pronto
    janela = j;
    const titulo = j === 'historico' ? 'Últimos acionamentos' : 'Acionamento finalizado';
    openModal(titulo, listaHistorico(historicoProps(registrosDaJanela(j))), [{ label: 'Fechar', variant: 'neutral', onClick: closeModal }]);
  }

  function acaoRegistro(r: Registro, acao: AcaoRegistro): void {
    if (acao === 'edit') reabrir(r);
    else if (acao === 'delete') excluir(r);
    else void deliver(r, acao);
  }

  /** "Editar": o acionamento volta ao formulário (com cópia das fotos) e sai do histórico até ser finalizado de novo. */
  function reabrir(r: Registro): void {
    if (ocupado || formularioAberto()) return; // com o formulário preenchido o botão já vem desativado
    confirmModal(
      'Editar acionamento',
      `O acionamento ${registroLabel(r)} volta ao formulário para você corrigir; ao finalizar, o corrigido volta ao topo do histórico.`,
      { label: 'Editar acionamento', variant: 'primary' },
      () => void exclusivo(() => reabrirAgora(r)),
    );
  }

  async function reabrirAgora(r: Registro): Promise<void> {
    if (formularioAberto()) return;
    tela.abort();
    try {
      // A tela pode ainda não ter contado as fotos do formulário (app recém-aberto): confere no próprio banco.
      if ((await listarFotos(GRUPO_ATUAL)).length) {
        render();
        showToast('O formulário tem fotos: finalize ou limpe antes de editar outro acionamento.', 'warning');
        return;
      }
      await copiarFotos(r.id, GRUPO_ATUAL);
    } catch {
      render();
      showToast('Não foi possível copiar as fotos no aparelho. Libere espaço e tente de novo.', 'error');
      return;
    }
    update((d) => reabrirDados(d, r));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Acionamento reaberto: corrija o que precisar e toque em "Finalizar acionamento".', 'info');
  }

  /** Troca só a lista da janela aberta (redesenhar a tela perderia o digitado). */
  function atualizarListaHistorico(): void {
    document.querySelector('[role="dialog"] [data-lista="historico"]')?.replaceWith(listaHistorico(historicoProps(registrosDaJanela(janela))));
  }

  /** Não redesenha a tela (perderia o que estiver sendo digitado); depois de excluir, o histórico volta. */
  function excluir(r: Registro): void {
    const voltar = janela;
    confirmModal(
      'Excluir acionamento',
      `Excluir o acionamento ${registroLabel(r)} do histórico, com as fotos dele? O PDF já baixado no celular não é apagado.`,
      { label: 'Excluir', variant: 'danger' },
      () => {
        update((d) => {
          d.historico = removerRegistro(d.historico, r);
        }, false);
        void limparFotos(r.id).catch(() => undefined);
        showToast('Acionamento excluído do histórico.', 'success');
        // O histórico volta (mesmo vazio, dizendo que não há acionamentos); "Acionamento finalizado" do excluído, não.
        if (voltar === 'historico') abrirHistorico(voltar);
      },
    );
  }

  // --- Voltar do sistema ------------------------------------------------------------------------------------
  // Com uma janela aberta, o voltar fecha a janela em vez de sair do app. No APK a MainActivity chama
  // window.ermitaBack() antes; no navegador, uma entrada extra no histórico "segura" o voltar.

  let backTrap = (history.state as { ermitaBackTrap?: boolean } | null)?.ermitaBackTrap === true;
  let backPendente = 0;

  function syncBackButton(): void {
    if (backPendente > 0) return; // o popstate pendente chama de novo
    if (isModalOpen() && !backTrap) {
      history.pushState({ ermitaBackTrap: true }, '');
      backTrap = true;
    } else if (!isModalOpen() && backTrap) {
      backTrap = false;
      backPendente++;
      history.back(); // desfaz a entrada extra ao fechar pelos botões da janela (o popstate é ignorado abaixo)
    }
  }

  window.ermitaBack = () => {
    if (!isModalOpen()) return false;
    closeModal();
    return true;
  };

  document.addEventListener(EVENTO_JANELA, syncBackButton);

  window.addEventListener('popstate', () => {
    if (backPendente > 0) {
      backPendente--;
      syncBackButton();
      return;
    }
    if (!backTrap) return;
    backTrap = false;
    closeModal();
  });

  // Botão do topo (ao lado do tema): o histórico a qualquer momento.
  botaoDoTopo(byId('historico-toggle'), History, 'Últimos acionamentos', () => abrirHistorico());

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') closeModal();
  });

  render();
  // Fotos de grupos que o estado não conhece (o app morreu no meio de uma ação): ocupam espaço e nunca apareceriam.
  const grupos = new Set([GRUPO_ATUAL, ...data.historico.map((r) => r.id), ...(data.reaberta ? [data.reaberta.id] : [])]);
  void manterSoGrupos(grupos).catch(() => undefined);
}
