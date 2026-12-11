import { gravarLocal, lerLocal } from '../armazenamento';
import { copiarTexto } from '../copiar';
import { gravarRascunho, lerRascunho } from '../domain/dados';
import {
  ACESSOS,
  acionamentoVazio,
  BITOLAS,
  CASOS,
  COMUNICACOES,
  MAX_FOTOS,
  OUTRO,
  PERGUNTAS,
  REDES_PRIMARIAS,
  REDES_SECUNDARIAS,
  RESPOSTAS,
  type Acionamento,
  type Escolha,
} from '../domain/formulario';
import { montarMensagem } from '../domain/mensagem';
import { camposFaltando } from '../domain/validacao';
import { linkWhatsApp } from '../domain/whatsapp';
import { guardarFoto, limparFotos, listarFotos, removerFoto, type Foto } from '../fotos';
import { reduzirImagem } from '../imagem';
import { androidBridge, base64ParaBlob, blobToBase64, FOTO_PENDENTE_EVENT } from '../platform';
import { btn, byId, desmarcarFaltando, h, marcarFaltando } from './dom';
import { closeModal, confirmModal, isModalOpen, toast } from './feedback';

/** Rascunho do formulário no aparelho (o número do WhatsApp vai junto e sobrevive ao "Limpar"). */
const CHAVE = 'ermita_acionamento:rascunho';

type ChaveEscolha = 'acesso' | 'redePrimaria' | 'redeSecundaria' | 'bitola';
type ChaveTexto = 'ocorrencia' | 'equipe' | 'endereco' | 'identificado' | 'servico' | 'material' | 'fone';
type ChaveLista = 'casos' | 'comunicacao';

interface FotoNaTela extends Foto {
  url: string;
}

/** Cor de cada resposta marcada (Sim verde, Não vermelho, N/A cinza), como no modelo original. */
const CLASSE_RESPOSTA: Record<(typeof RESPOSTAS)[number], string> = { Sim: 'chip-sim', Não: 'chip-nao', 'N/A': 'chip-na' };

const obrigatorio = () => h('span', { class: 'req', 'aria-hidden': 'true' }, '*');

/**
 * Tela única do app: o formulário (montado a partir de domain/formulario.ts), a prévia da mensagem e a barra de
 * ações. Cada alteração atualiza o estado, a prévia e o rascunho gravado, sem redesenhar (o foco e o teclado ficam).
 */
export function iniciarTela(raiz: HTMLElement, barra: HTMLElement): void {
  let a: Acionamento = lerRascunho(lerLocal(CHAVE));
  let fotos: FotoNaTela[] = [];
  /** Muda a cada "Limpar": anexo que começou antes não volta para o formulário limpo. */
  let geracao = 0;
  /** Campos "Outro" e quando cada um aparece. */
  let outros: { el: HTMLElement; visivel: () => boolean }[] = [];
  const previa = h('pre', { id: 'preview', class: 'previa' });
  const miniaturas = h('div', { class: 'thumbs', id: 'thumbs' });
  const infoFotos = h('div', { class: 'dica', id: 'fotoInfo', 'aria-live': 'polite' });

  function atualizar(): void {
    for (const o of outros) o.el.hidden = !o.visivel();
    previa.textContent = montarMensagem(a);
    gravarLocal(CHAVE, gravarRascunho(a));
  }

  // --- Peças do formulário ---------------------------------------------------------------------------------

  const card = (titulo: string, ...filhos: (Node | Node[])[]) => h('section', { class: 'card' }, h('h2', { class: 'card-titulo' }, titulo), ...filhos);

  /** Campo "Outro": aparece só com a opção OUTRO escolhida; o texto fica guardado mesmo escondido. */
  function campoOutro(chave: ChaveEscolha, id: string, placeholder: string): HTMLInputElement {
    const el = h('input', { type: 'text', id, class: 'field outro', placeholder, 'aria-label': placeholder, value: a[chave].outro });
    el.addEventListener('input', () => {
      a[chave] = { ...a[chave], outro: el.value };
      atualizar();
    });
    outros.push({ el, visivel: () => a[chave].opcao === OUTRO });
    return el;
  }

  function chips(
    name: string,
    tipo: 'checkbox' | 'radio',
    opcoes: readonly { valor: string; rotulo: string; classe?: string }[],
    marcado: (valor: string) => boolean,
    aoMarcar: (valor: string, ligado: boolean) => void,
  ): HTMLDivElement {
    return h(
      'div',
      { class: 'chips' },
      opcoes.map((o) => {
        const input = h('input', { type: tipo, name, value: o.valor });
        input.checked = marcado(o.valor);
        input.addEventListener('change', () => {
          aoMarcar(o.valor, input.checked);
          atualizar();
        });
        // `escolha`: o gancho de opção dos temas do Prod (os blocos Windows desenham a pílula como botão).
        return h('label', { class: `chip escolha${o.classe ? ` ${o.classe}` : ''}` }, input, o.rotulo);
      }),
    );
  }

  /** Tipos de caso: o título do cartão é o nome do grupo. */
  function grupoCasos(): HTMLDivElement {
    const grupo = caixas('caso', 'casos', CASOS);
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', 'Tipo de caso');
    return grupo;
  }

  const opcoesDe = (lista: readonly string[]) => lista.map((v) => ({ valor: v, rotulo: v }));

  /** Caixas de marcar; o id do grupo é o do modelo (`casos`, `comunicacao`). */
  function caixas(name: string, chave: ChaveLista, lista: readonly string[]): HTMLDivElement {
    const grupo = chips(name, 'checkbox', opcoesDe(lista), (v) => a[chave].includes(v), (v, ligado) => {
      a[chave] = ligado ? [...a[chave], v] : a[chave].filter((x) => x !== v);
    });
    grupo.id = chave;
    return grupo;
  }

  /** Grupo de escolha única com "Outro" (acesso, redes). `id` do grupo = `name` (o acesso é marcado se faltar). */
  function escolhaUnica(name: string, chave: Exclude<ChaveEscolha, 'bitola'>, titulo: string, lista: readonly string[], placeholder: string, exigido = false): HTMLDivElement {
    const grupo = chips(name, 'radio', [...opcoesDe(lista), { valor: OUTRO, rotulo: 'Outro' }], (v) => a[chave].opcao === v, (v) => {
      a[chave] = { ...a[chave], opcao: v } satisfies Escolha;
    });
    grupo.id = name;
    grupo.setAttribute('role', 'radiogroup');
    grupo.setAttribute('aria-labelledby', `${name}-titulo`);
    if (exigido) grupo.setAttribute('aria-required', 'true');
    return h('div', { class: 'grupo-opcoes' }, tituloDoGrupo(`${name}-titulo`, titulo, exigido), grupo, campoOutro(chave, `${name}_outro`, placeholder));
  }

  /** Título de um grupo de opções (o grupo aponta para ele com aria-labelledby). */
  function tituloDoGrupo(id: string, texto: string, exigido = false): HTMLParagraphElement {
    return h('p', { class: 'rotulo', id }, texto, exigido && ' ', exigido && obrigatorio());
  }

  function rotulo(para: string, texto: string, exigido = false): HTMLLabelElement {
    return h('label', { class: 'rotulo', for: para }, texto, exigido && ' ', exigido && obrigatorio());
  }

  function texto(chave: ChaveTexto, attrs: Record<string, string> = {}, longo = false): HTMLInputElement | HTMLTextAreaElement {
    const el = longo ? h('textarea', { id: chave, class: 'field', ...attrs }) : h('input', { type: 'text', id: chave, class: 'field', ...attrs });
    el.value = a[chave];
    el.addEventListener('input', () => {
      a[chave] = el.value;
      atualizar();
    });
    return el;
  }

  function seletorBitola(): HTMLSelectElement {
    const el = h(
      'select',
      { id: 'bitola', class: 'field' },
      h('option', { value: '' }, 'Selecione…'),
      BITOLAS.map((b) => h('option', { value: b }, b)),
      h('option', { value: OUTRO }, 'Outra (digitar)'),
    );
    el.value = a.bitola.opcao;
    el.addEventListener('change', () => {
      a.bitola = { ...a.bitola, opcao: el.value };
      atualizar();
    });
    return el;
  }

  function perguntas(): HTMLElement[] {
    return PERGUNTAS.map((p, i) =>
      h(
        'div',
        { class: 'q', role: 'radiogroup', 'aria-labelledby': `q${i}-titulo` },
        h('p', { id: `q${i}-titulo` }, `${i + 1}. ${p}`),
        chips(`q${i}`, 'radio', RESPOSTAS.map((r) => ({ valor: r, rotulo: r, classe: CLASSE_RESPOSTA[r] })), (v) => a.confirmacoes[i] === v, (v) => {
          a.confirmacoes = a.confirmacoes.map((r, j) => (j === i ? (v as (typeof RESPOSTAS)[number]) : r));
        }),
      ),
    );
  }

  // --- Fotos ---------------------------------------------------------------------------------------------------

  const miniatura = (f: FotoNaTela, i: number) =>
    h(
      'div',
      { class: 'thumb' },
      h('img', { src: f.url, alt: `Foto ${i + 1}` }),
      h('button', { type: 'button', class: 'remover-foto', 'aria-label': `Remover foto ${i + 1}`, onClick: () => void tirarFoto(f) }, h('span', { 'aria-hidden': 'true' }, '✕')),
    );

  function contarFotos(): void {
    infoFotos.textContent = fotos.length ? `${fotos.length} foto(s) anexada(s).` : 'Nenhuma foto anexada.';
  }

  /** Redesenha a grade inteira (ao abrir e ao remover, que renumera); anexar só acrescenta a miniatura nova. */
  function desenharFotos(): void {
    miniaturas.replaceChildren(...fotos.map(miniatura));
    contarFotos();
  }

  const naTela = (f: Foto): FotoNaTela => ({ ...f, url: URL.createObjectURL(f.blob) });

  async function anexar(arquivos: Blob[]): Promise<void> {
    const minhaGeracao = geracao;
    for (const arquivo of arquivos) {
      if (!arquivo.type.startsWith('image/')) continue;
      if (fotos.length >= MAX_FOTOS) {
        toast(`No máximo ${MAX_FOTOS} fotos por envio.`);
        break;
      }
      const blob = await reduzirImagem(arquivo);
      if (minhaGeracao !== geracao) return; // "Limpar" no meio: o resto não entra
      // Sem IndexedDB a foto fica só na memória (vale até fechar o app), como no modelo original.
      const foto = await guardarFoto(blob).catch(() => ({ id: crypto.randomUUID(), blob }));
      if (minhaGeracao !== geracao) {
        await removerFoto(foto.id).catch(() => undefined);
        return;
      }
      const nova = naTela(foto);
      fotos.push(nova);
      miniaturas.append(miniatura(nova, fotos.length - 1));
      contarFotos();
    }
  }

  /**
   * Foto que a câmera entregou depois de o Android fechar e reabrir o app (sem ninguém esperando a resposta): o
   * Android guarda e a página pega aqui, ao abrir e quando ele avisa (FOTO_PENDENTE_EVENT).
   */
  function pegarFotoPendente(): void {
    const base64 = androidBridge?.fotoPendente();
    if (!base64) return;
    void anexar([base64ParaBlob(base64, 'image/jpeg')]);
  }

  async function tirarFoto(f: FotoNaTela): Promise<void> {
    URL.revokeObjectURL(f.url);
    fotos = fotos.filter((x) => x.id !== f.id);
    desenharFotos();
    await removerFoto(f.id).catch(() => undefined);
  }

  function seletorDeFoto(id: string, attrs: Record<string, string | boolean>): HTMLInputElement {
    const el = h('input', { type: 'file', id, accept: 'image/*', hidden: true, ...attrs });
    el.addEventListener('change', () => {
      void anexar([...(el.files ?? [])]);
      el.value = '';
    });
    return el;
  }

  function cartaoFotos(): HTMLElement {
    const camera = seletorDeFoto('fotoCamera', { capture: 'environment' });
    const galeria = seletorDeFoto('fotoGaleria', { multiple: true });
    const botaoFoto = (rotulo: string, input: HTMLInputElement) =>
      h('button', { type: 'button', class: `${btn('foto', 'barra')} flex-1 min-w-[140px]`, onClick: () => input.click() }, rotulo);
    return card(
      'Fotos',
      h('div', { class: 'foto-btns' }, botaoFoto('📷 Tirar foto', camera), botaoFoto('🖼️ Anexar da galeria', galeria)),
      camera,
      galeria,
      miniaturas,
      infoFotos,
    );
  }

  // --- Formulário ----------------------------------------------------------------------------------------------

  function montar(): void {
    outros = [];
    const form = h('form', { id: 'f', autocomplete: 'off', novalidate: true, onSubmit: (e) => e.preventDefault() });
    form.append(
      card('Tipo de caso', grupoCasos(), h('div', { class: 'dica' }, 'Pode marcar mais de um.')),
      card('Em todos os casos confirmar', h('div', { id: 'perguntas' }, perguntas())),
      card(
        'Dados do serviço',
        rotulo('ocorrencia', 'Número da Ocorrência', true),
        texto('ocorrencia', { inputmode: 'numeric', 'aria-required': 'true' }),
        rotulo('equipe', 'Equipe', true),
        texto('equipe', { 'aria-required': 'true' }),
        rotulo('endereco', 'Endereço do local do serviço / como chegar lá', true),
        texto('endereco', { 'aria-required': 'true' }, true),
        escolhaUnica('acesso', 'acesso', 'Condição de ACESSO ao local do serviço', ACESSOS, 'Descreva a condição de acesso', true),
        h(
          'div',
          { class: 'grupo-opcoes', role: 'group', 'aria-labelledby': 'comunicacao-titulo' },
          tituloDoGrupo('comunicacao-titulo', 'Meio de COMUNICAÇÃO disponível no local'),
          caixas('comunicacao', 'comunicacao', COMUNICACOES),
        ),
      ),
      card(
        'Rede',
        escolhaUnica('rede_primaria', 'redePrimaria', 'Tipo de REDE PRIMÁRIA (MT)', REDES_PRIMARIAS, 'Digite o tipo de rede primária'),
        rotulo('bitola', 'BITOLA da rede primária identificada no local'),
        seletorBitola(),
        campoOutro('bitola', 'bitola_outro', 'Digite a bitola'),
        escolhaUnica('rede_secundaria', 'redeSecundaria', 'Tipo de REDE SECUNDÁRIA', REDES_SECUNDARIAS, 'Digite o tipo de rede secundária'),
      ),
      card(
        'Serviço',
        rotulo('identificado', 'O que foi identificado em campo'),
        texto('identificado', {}, true),
        rotulo('servico', 'O que é pra ser feito (SERVIÇO)'),
        texto('servico', {}, true),
        rotulo('material', 'Material necessário'),
        texto('material', {}, true),
      ),
      cartaoFotos(),
      card(
        'Envio',
        rotulo('fone', 'Número do WhatsApp de destino (opcional)'),
        texto('fone', { type: 'tel', inputmode: 'numeric', placeholder: 'Ex.: 5592999999999', 'aria-describedby': 'fone-dica' }),
        h('div', { class: 'dica', id: 'fone-dica' }, 'Com DDI 55 + DDD + número. Deixe vazio para escolher o contato ou grupo no WhatsApp. O número fica salvo neste aparelho.'),
        h('details', null, h('summary', null, 'Ver prévia da mensagem'), previa),
      ),
    );
    raiz.replaceChildren(form);
    desenharFotos();
    atualizar();
  }

  // --- Ações ---------------------------------------------------------------------------------------------------

  /** Obrigatórios: marca o que falta, rola até o primeiro e avisa. */
  function validar(): boolean {
    const faltam = camposFaltando(a);
    for (const id of faltam) marcarFaltando(byId(id));
    const primeiro = faltam[0];
    if (!primeiro) return true;
    byId(primeiro).scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Preencha os campos obrigatórios (*)');
    return false;
  }

  async function enviar(botao: HTMLButtonElement): Promise<void> {
    if (!validar()) return;
    const msg = montarMensagem(a);
    if (fotos.length) {
      botao.disabled = true; // preparar as fotos leva um instante: evita o segundo toque mandar duas vezes
      try {
        if (await enviarComFotos(msg)) return;
      } finally {
        botao.disabled = false;
      }
    }
    const url = linkWhatsApp(msg, a.fone);
    if (androidBridge) {
      const erro = androidBridge.abrirWhatsApp(url);
      if (erro) toast(erro);
    } else {
      window.open(url, '_blank');
    }
  }

  /**
   * Fotos e texto juntos pelo compartilhamento (o texto também vai para a área de transferência: se o app não o
   * levar, é só colar). true = resolvido aqui; false = segue só com o texto pelo link do WhatsApp.
   */
  async function enviarComFotos(msg: string): Promise<boolean> {
    if (androidBridge) {
      await copiarTexto(msg);
      const base64 = await Promise.all(fotos.map((f) => blobToBase64(f.blob)));
      toast(androidBridge.enviarFotos(msg, JSON.stringify(base64)) || 'Escolha o contato ou grupo no WhatsApp. O texto também foi copiado.');
      return true;
    }
    const files = fotos.map((f, i) => new File([f.blob], `foto-${i + 1}.jpg`, { type: 'image/jpeg' }));
    if (navigator.canShare?.({ files })) {
      await copiarTexto(msg);
      try {
        await navigator.share({ files, text: msg });
        toast('Escolha o WhatsApp. O texto também foi copiado.');
      } catch (e) {
        if ((e as Error).name !== 'AbortError') toast('Não foi possível compartilhar as fotos.');
      }
      return true;
    }
    toast('Este navegador não envia fotos direto. Anexe as fotos no WhatsApp.');
    return false;
  }

  function limpar(): void {
    confirmModal('Limpar formulário', 'Limpar todas as respostas?', { label: 'Limpar', variant: 'danger' }, () => {
      a = acionamentoVazio(a.fone);
      geracao++;
      for (const f of fotos) URL.revokeObjectURL(f.url);
      fotos = [];
      void limparFotos().catch(() => undefined);
      montar();
      for (const el of document.querySelectorAll('.faltando')) desmarcarFaltando(el);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  const enviarBtn = h('button', { type: 'button', id: 'btnEnviar', class: `${btn('whatsapp', 'barra')} flex-[2]`, onClick: () => void enviar(enviarBtn) }, iconeWhatsApp(), 'Enviar WhatsApp');
  barra.replaceChildren(
    h('button', { type: 'button', id: 'btnLimpar', class: `${btn('perigo', 'barra')} flex-1`, onClick: limpar }, 'Limpar'),
    h('button', {
      type: 'button',
      id: 'btnCopiar',
      class: `${btn('neutral', 'barra')} flex-1`,
      onClick: async () => toast((await copiarTexto(montarMensagem(a))) ? 'Texto copiado!' : 'Não foi possível copiar'),
    }, 'Copiar'),
    enviarBtn,
  );

  // Voltar do Android (MainActivity): fecha a janela aberta antes de sair do app.
  window.ermitaBack = () => {
    if (!isModalOpen()) return false;
    closeModal();
    return true;
  };

  montar();
  const geracaoInicial = geracao;
  void listarFotos()
    .then((salvas) => {
      if (geracaoInicial !== geracao) return; // "Limpar" antes da lista chegar
      // As salvas vêm antes; as anexadas enquanto a lista não chegava (já gravadas, ids iguais) não se repetem.
      const naMemoria = new Set(fotos.map((f) => f.id));
      fotos = [...salvas.filter((f) => !naMemoria.has(f.id)).map(naTela), ...fotos];
      desenharFotos();
    })
    .catch(() => undefined)
    .finally(pegarFotoPendente);
  window.addEventListener(FOTO_PENDENTE_EVENT, pegarFotoPendente);
}

/** Ícone do WhatsApp do modelo original (desenho estático, nenhum dado do usuário). */
function iconeWhatsApp(): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ width: '20', height: '20', viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.1-1.2l-.5-.3z',
  );
  svg.append(path);
  return svg;
}
