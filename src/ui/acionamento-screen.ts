import { CheckCircle2 } from 'lucide';
import { dataHoraBR, ocorrenciaLabel } from '../domain/format';
import {
  ACESSOS,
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
import type { Registro } from '../domain/types';
import { camposFaltando } from '../domain/validacao';
import { GRUPO_ATUAL, guardarFoto, listarFotos, removerFoto, type Foto } from '../fotos';
import { reduzirImagem } from '../imagem';
import { androidBridge, base64ParaBlob, FOTO_PENDENTE_EVENT } from '../platform';
import { btn, byId, CALLOUT, h, icon, marcarFaltando } from './dom';
import { showToast } from './feedback';

type ChaveEscolha = 'acesso' | 'redePrimaria' | 'redeSecundaria' | 'bitola';
type ChaveTexto = 'ocorrencia' | 'equipe' | 'endereco' | 'identificado' | 'servico' | 'material' | 'fone';
type ChaveLista = 'casos' | 'comunicacao';

interface FotoNaTela extends Foto {
  url: string;
}

export interface AcionamentoScreenProps {
  /** O formulário como está gravado (a tela guarda o próprio estado e avisa cada alteração por `onChange`). */
  inicial: Acionamento;
  /** Corrigindo um acionamento do histórico ("Editar"): a tela avisa no topo. */
  reaberta: Registro | null;
  /** Barra fixa de baixo (index.html, `#acoes`): Limpar, Copiar e Enviar WhatsApp. */
  barra: HTMLElement;
  /** Cada alteração: o app grava o rascunho, sem redesenhar. */
  onChange: (a: Acionamento) => void;
  /** Quantas fotos o formulário tem agora (o "Editar" do histórico só vale com o formulário vazio). */
  onFotos: (n: number) => void;
  onLimpar: () => void;
  onCopiar: (a: Acionamento) => void;
  /** Já com os obrigatórios conferidos. */
  onEnviar: (a: Acionamento, fotos: readonly Blob[], botao: HTMLButtonElement) => Promise<void>;
  /** Já com os obrigatórios conferidos; `fotos` = quantas vão junto. */
  onFinalizar: () => void;
  /** Abortado quando o app redesenha a tela (Limpar, Finalizar, Editar): o que esta tela começou não volta. */
  signal: AbortSignal;
}

/** Cor de cada resposta marcada (Sim verde, Não vermelho, N/A cinza), como no modelo original. */
const CLASSE_RESPOSTA: Record<(typeof RESPOSTAS)[number], string> = { Sim: 'chip-sim', Não: 'chip-nao', 'N/A': 'chip-na' };

const obrigatorio = () => h('span', { class: 'req', 'aria-hidden': 'true' }, '*');

/**
 * A tela do acionamento: o formulário (montado a partir de domain/formulario.ts), as fotos, a prévia da mensagem e a
 * barra de ações. Cada alteração atualiza o estado, a prévia e o rascunho gravado, sem redesenhar (o foco e o teclado
 * ficam). Ids e `name` dos campos são os do modelo original (o e2e preenche os dois com os mesmos seletores).
 */
export function acionamentoScreen(p: AcionamentoScreenProps): HTMLElement {
  const a: Acionamento = structuredClone(p.inicial);
  let fotos: FotoNaTela[] = [];
  /** Campos "Outro" e quando cada um aparece. */
  const outros: { el: HTMLElement; visivel: () => boolean }[] = [];
  const previa = h('pre', { id: 'preview', class: 'previa' });
  const miniaturas = h('div', { class: 'thumbs', id: 'thumbs' });
  const infoFotos = h('div', { class: 'dica', id: 'fotoInfo', 'aria-live': 'polite' });

  function atualizar(): void {
    for (const o of outros) o.el.hidden = !o.visivel();
    previa.textContent = montarMensagem(a);
  }

  function mudou(): void {
    atualizar();
    p.onChange(structuredClone(a));
  }

  // --- Peças do formulário ---------------------------------------------------------------------------------

  const card = (titulo: string, ...filhos: (Node | Node[] | false | null)[]) => h('section', { class: 'card' }, h('h2', { class: 'card-titulo' }, titulo), ...filhos);

  /** Campo "Outro": aparece só com a opção OUTRO escolhida; o texto fica guardado mesmo escondido. */
  function campoOutro(chave: ChaveEscolha, id: string, placeholder: string): HTMLInputElement {
    const el = h('input', { type: 'text', id, class: 'field outro', placeholder, 'aria-label': placeholder, value: a[chave].outro });
    el.addEventListener('input', () => {
      a[chave] = { ...a[chave], outro: el.value };
      mudou();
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
          mudou();
        });
        // `escolha`: o gancho de opção dos temas do Prod (os blocos Windows desenham a pílula como botão).
        return h('label', { class: `chip escolha${o.classe ? ` ${o.classe}` : ''}` }, input, o.rotulo);
      }),
    );
  }

  const opcoesDe = (lista: readonly string[]) => lista.map((v) => ({ valor: v, rotulo: v }));

  /** Caixas de marcar; o id do grupo é o do modelo (`casos`, `comunicacao`). */
  function caixas(name: string, chave: ChaveLista, lista: readonly string[], rotulo: Record<string, string>): HTMLDivElement {
    const grupo = chips(name, 'checkbox', opcoesDe(lista), (v) => a[chave].includes(v), (v, ligado) => {
      a[chave] = ligado ? [...a[chave], v] : a[chave].filter((x) => x !== v);
    });
    grupo.id = chave;
    grupo.setAttribute('role', 'group');
    for (const [k, v] of Object.entries(rotulo)) grupo.setAttribute(k, v);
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
    return h('div', { class: 'grupo-opcoes' }, rotulo('p', `${name}-titulo`, titulo, exigido), grupo, campoOutro(chave, `${name}_outro`, placeholder));
  }

  /** Rótulo de campo (`label for`) ou título de um grupo de opções (`p` com id, apontado por aria-labelledby). */
  function rotulo(tag: 'label' | 'p', alvo: string, texto: string, exigido = false): HTMLElement {
    const filhos = [texto, exigido && ' ', exigido && obrigatorio()];
    return tag === 'label' ? h('label', { class: 'rotulo', for: alvo }, filhos) : h('p', { class: 'rotulo', id: alvo }, filhos);
  }

  function texto(chave: ChaveTexto, attrs: Record<string, string> = {}, longo = false): HTMLInputElement | HTMLTextAreaElement {
    const el = longo ? h('textarea', { id: chave, class: 'field', ...attrs }) : h('input', { type: 'text', id: chave, class: 'field', ...attrs });
    el.value = a[chave];
    el.addEventListener('input', () => {
      a[chave] = el.value;
      mudou();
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
      mudou();
    });
    return el;
  }

  function perguntas(): HTMLElement[] {
    return PERGUNTAS.map((pergunta, i) =>
      h(
        'div',
        { class: 'q', role: 'radiogroup', 'aria-labelledby': `q${i}-titulo` },
        h('p', { id: `q${i}-titulo` }, `${i + 1}. ${pergunta}`),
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
    p.onFotos(fotos.length);
  }

  /** Redesenha a grade inteira (ao abrir e ao remover, que renumera); anexar só acrescenta a miniatura nova. */
  function desenharFotos(): void {
    miniaturas.replaceChildren(...fotos.map(miniatura));
    contarFotos();
  }

  const naTela = (f: Foto): FotoNaTela => ({ ...f, url: URL.createObjectURL(f.blob) });

  async function anexar(arquivos: Blob[]): Promise<void> {
    for (const arquivo of arquivos) {
      if (!arquivo.type.startsWith('image/')) continue;
      if (fotos.length >= MAX_FOTOS) {
        showToast(`No máximo ${MAX_FOTOS} fotos por acionamento.`, 'warning');
        break;
      }
      const blob = await reduzirImagem(arquivo);
      if (p.signal.aborted) return; // "Limpar" (ou Finalizar) no meio: o resto não entra
      let foto: Foto;
      try {
        foto = await guardarFoto(blob, GRUPO_ATUAL);
      } catch {
        showToast('Não foi possível guardar a foto no aparelho. Libere espaço e tente de novo.', 'error');
        return;
      }
      if (p.signal.aborted) {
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
    if (base64) void anexar([base64ParaBlob(base64, 'image/jpeg')]);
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
    const botaoFoto = (texto: string, input: HTMLInputElement) =>
      h('button', { type: 'button', class: `${btn('foto', 'barra')} flex-1 min-w-[140px]`, onClick: () => input.click() }, texto);
    return card('Fotos', h('div', { class: 'foto-btns' }, botaoFoto('📷 Tirar foto', camera), botaoFoto('🖼️ Anexar da galeria', galeria)), camera, galeria, miniaturas, infoFotos);
  }

  // --- Ações ---------------------------------------------------------------------------------------------------

  /** Obrigatórios: marca o que falta, rola até o primeiro e avisa. */
  function validar(): boolean {
    const faltam = camposFaltando(a);
    for (const id of faltam) marcarFaltando(byId(id));
    const primeiro = faltam[0];
    if (!primeiro) return true;
    byId(primeiro).scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast('Preencha os campos obrigatórios (*)', 'warning');
    return false;
  }

  const enviarBtn = h(
    'button',
    {
      type: 'button',
      id: 'btnEnviar',
      class: `${btn('whatsapp', 'barra')} flex-[2]`,
      onClick: () => {
        if (validar()) void p.onEnviar(a, fotos.map((f) => f.blob), enviarBtn);
      },
    },
    iconeWhatsApp(),
    'Enviar WhatsApp',
  );
  p.barra.replaceChildren(
    h('button', { type: 'button', id: 'btnLimpar', class: `${btn('perigo', 'barra')} flex-1`, onClick: p.onLimpar }, 'Limpar'),
    h('button', { type: 'button', id: 'btnCopiar', class: `${btn('neutral', 'barra')} flex-1`, onClick: () => p.onCopiar(a) }, 'Copiar'),
    enviarBtn,
  );

  const finalizar = h(
    'button',
    {
      type: 'button',
      id: 'btn-finalizar',
      class: `${btn('accent', 'lg')} w-full`,
      onClick: () => {
        if (validar()) p.onFinalizar();
      },
    },
    icon(CheckCircle2, 'w-5 h-5'),
    'Finalizar acionamento',
  );

  // --- Formulário ----------------------------------------------------------------------------------------------

  const form = h(
    'form',
    { id: 'f', autocomplete: 'off', novalidate: true, onSubmit: (e) => e.preventDefault() },
    p.reaberta &&
      h(
        'div',
        { class: CALLOUT.warning, role: 'status', 'data-testid': 'corrigindo' },
        `Corrigindo o acionamento da ocorrência ${ocorrenciaLabel(p.reaberta.dados.ocorrencia)} (finalizado em ${dataHoraBR(new Date(p.reaberta.finalizadoEm))}). Toque em "Finalizar acionamento" para guardar a correção, ou em "Limpar" para descartá-la.`,
      ),
    card(
      'Tipo de caso',
      caixas('caso', 'casos', CASOS, { 'aria-label': 'Tipo de caso' }),
      h('div', { class: 'dica' }, 'Pode marcar mais de um.'),
    ),
    card('Em todos os casos confirmar', h('div', { id: 'perguntas' }, perguntas())),
    card(
      'Dados do serviço',
      rotulo('label', 'ocorrencia', 'Número da Ocorrência', true),
      texto('ocorrencia', { inputmode: 'numeric', 'aria-required': 'true' }),
      rotulo('label', 'equipe', 'Equipe', true),
      texto('equipe', { 'aria-required': 'true' }),
      rotulo('label', 'endereco', 'Endereço do local do serviço / como chegar lá', true),
      texto('endereco', { 'aria-required': 'true' }, true),
      escolhaUnica('acesso', 'acesso', 'Condição de ACESSO ao local do serviço', ACESSOS, 'Descreva a condição de acesso', true),
      h(
        'div',
        { class: 'grupo-opcoes' },
        rotulo('p', 'comunicacao-titulo', 'Meio de COMUNICAÇÃO disponível no local'),
        caixas('comunicacao', 'comunicacao', COMUNICACOES, { 'aria-labelledby': 'comunicacao-titulo' }),
      ),
    ),
    card(
      'Rede',
      escolhaUnica('rede_primaria', 'redePrimaria', 'Tipo de REDE PRIMÁRIA (MT)', REDES_PRIMARIAS, 'Digite o tipo de rede primária'),
      rotulo('label', 'bitola', 'BITOLA da rede primária identificada no local'),
      seletorBitola(),
      campoOutro('bitola', 'bitola_outro', 'Digite a bitola'),
      escolhaUnica('rede_secundaria', 'redeSecundaria', 'Tipo de REDE SECUNDÁRIA', REDES_SECUNDARIAS, 'Digite o tipo de rede secundária'),
    ),
    card(
      'Serviço',
      rotulo('label', 'identificado', 'O que foi identificado em campo'),
      texto('identificado', {}, true),
      rotulo('label', 'servico', 'O que é pra ser feito (SERVIÇO)'),
      texto('servico', {}, true),
      rotulo('label', 'material', 'Material necessário'),
      texto('material', {}, true),
    ),
    cartaoFotos(),
    card(
      'Envio',
      rotulo('label', 'fone', 'Número do WhatsApp de destino (opcional)'),
      texto('fone', { type: 'tel', inputmode: 'numeric', placeholder: 'Ex.: 5592999999999', 'aria-describedby': 'fone-dica' }),
      h('div', { class: 'dica', id: 'fone-dica' }, 'Com DDI 55 + DDD + número. Deixe vazio para escolher o contato ou grupo no WhatsApp. O número fica salvo neste aparelho.'),
      h('details', null, h('summary', null, 'Ver prévia da mensagem'), previa),
      h('div', { class: 'finalizar' }, finalizar, h('p', { class: 'dica' }, 'Guarda no histórico (botão no topo), com o PDF para baixar, abrir ou compartilhar. O formulário volta em branco.')),
    ),
  );

  atualizar();
  desenharFotos();
  void listarFotos(GRUPO_ATUAL)
    .then((salvas) => {
      if (p.signal.aborted) return;
      // As salvas vêm antes; as anexadas enquanto a lista não chegava (já gravadas, ids iguais) não se repetem.
      const naMemoria = new Set(fotos.map((f) => f.id));
      fotos = [...salvas.filter((f) => !naMemoria.has(f.id)).map(naTela), ...fotos];
      desenharFotos();
    })
    .catch(() => undefined)
    .finally(() => {
      if (!p.signal.aborted) pegarFotoPendente();
    });
  window.addEventListener(FOTO_PENDENTE_EVENT, pegarFotoPendente, { signal: p.signal });
  // A tela saiu (Limpar, Finalizar, Editar): as miniaturas não são mais mostradas.
  p.signal.addEventListener('abort', () => {
    for (const f of fotos) URL.revokeObjectURL(f.url);
  });
  return form;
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
