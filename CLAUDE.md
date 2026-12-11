# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Acionamento: o eletricista preenche o Acionamento de Manutenção, envia texto + fotos pelo WhatsApp e finaliza: o
acionamento vai para o histórico com o PDF (baixar, abrir, compartilhar, editar). APK Android
(WebView com o build web), 100% offline exceto o envio e a atualização. Nome do projeto/repositório
`Ermita_Acionamento_App`, nome do app "Acionamento", dono "Ermita App" (rodapé "© Ermita App"). Textos, docs e
commits em pt-BR. Referência obrigatória de desenho e de funcionalidade: `design/acionamento-manutencao-pagina.html` (o
modelo original) e, para o PDF, `design/exemplo_Acionamento_de_Manutencao_dd-mm-aaaa.pdf`; estrutura, botões, temas e
atualizador seguem o `C:\dev\Ferracine_Prod`.

## Comandos

`pnpm lint` · `pnpm test` (Vitest, `tests/unit`, ambiente node; fotos com fake-indexeddb) · `pnpm test:android`
(JUnit) · `pnpm build` · `pnpm test:e2e` (Playwright contra `pnpm preview :4173`, Chrome, Pixel 7; rode `pnpm build`
antes) · `pnpm check` (tudo, antes de commitar) · `pnpm apk` (release/Acionamento-<versão>.apk) · `pnpm icons` ·
`pnpm logo` (PNG do logo do PDF) · `pnpm release`. Um arquivo de teste: `pnpm test mensagem` / `pnpm test:e2e formulario`. Referência dos temas mudou de propósito:
`pnpm test:e2e temas --update-snapshots`.

APK: JDK 17 em `C:\dev\jdk-17.0.2` (os scripts usam se `JAVA_HOME` faltar), SDK em `android/local.properties` (fora
do git). Assinatura: `C:\dev\.secrets\ermita-acionamento-release.jks` + `ERMITA_ACIONAMENTO_KEYSTORE_FILE/_PASSWORD`,
`ERMITA_ACIONAMENTO_KEY_ALIAS/_KEY_PASSWORD` no `C:\dev\.env` (lidas pelo `android/app/build.gradle.kts`). Perder a
chave impede atualizar os aparelhos. Versão do APK = `package.json` (versionCode = major·10000 + minor·100 + patch).
Teste no A23: `adb -s RX8TA06NC3W install -r release/Acionamento-*.apk` (print antes de cada toque).

## Arquitetura

Mesma estrutura do Ferracine Prod (`C:\dev\Ferracine_Prod`): ao mudar uma peça comum (topo, botões, janelas, balões,
entrega do PDF, voltar, atualizador, temas), confira a do Prod e mantenha as duas iguais.

- `src/domain/` é puro (sem DOM, sem storage):
  - `formulario.ts`: listas e textos do modelo, na ordem dele (casos, perguntas, acessos, redes, bitolas). `OUTRO`
    (`__outro`) = opção "Outro": vale o texto digitado (`valorEscolha`); o texto fica guardado mesmo com outra opção.
    `estaVazio`: formulário sem nada além do número do WhatsApp.
  - `mensagem.ts`: `montarMensagem`, **byte a byte igual ao modelo** (o e2e compara com o HTML original). Marcados
    saem na ordem da tela, não na do toque. Nada de maiúsculas forçadas na tela nem na mensagem; só o PDF usa
    maiúsculas.
  - `validacao.ts`: obrigatórios na ordem da tela (ocorrência, equipe, endereço, acesso; "Outro" sem texto →
    `acesso_outro`).
  - `relatorio.ts`: as 22 linhas do PDF (rótulos exatos do modelo; resposta em maiúsculas, "—" se vazia; casos
    SIM/NÃO; item 9 é linha de seção), `nomeArquivoPdf`, `rodapeRelatorio`.
  - `types.ts` (`Registro`, `AppData`, `HISTORICO_KEPT` = 10), `format.ts`, `whatsapp.ts`, `update.ts` (regras do
    atualizador, iguais às do Prod; repositório e prefixo do APK daqui).
- `src/storage.ts`: `AppData {versao: 1, rascunho, historico, reaberta}` em `ermita_acionamento:v1`, lido pelos
  esquemas campo a campo (`Esquema`/`montar`, como no Prod: campo novo em `Acionamento` sem leitor não compila) +
  cópia no IndexedDB (`espelho.ts`, contador `:seq`), que vale se o localStorage sumir ou estiver atrasado. Regras do
  histórico: `finalizarDados` (devolve os grupos de fotos a apagar), `reabrirDados` ("Editar": o original fica em
  `reaberta` até finalizar ou limpar), `limparDados` (com `reaberta`, o original volta pela data). Mudança
  incompatível: suba `versao` e converta.
- `src/app.ts`: controlador (o desenho do `app.ts` do Prod). Toda mutação passa por `update()` (grava e redesenha);
  o que a tela digita, por `touch()` (só grava). Finalizar → janela "Acionamento finalizado"; botão do topo →
  "Últimos acionamentos" (`ui/historico.ts`: Baixar PDF, Abrir PDF, Compartilhar, Editar, Excluir). Entrega do PDF
  como no Prod: `viaAndroid` → `saveFile`/`openFile`/`shareFile`; no navegador, download/`window.open`/
  `navigator.share`. Só "Baixar" marca `baixadaEm`. jsPDF carregado sob demanda (`pdf.ts`). Voltar: com janela
  aberta, `window.ermitaBack()` (APK) ou a entrada extra no histórico do navegador fecha a janela.
- `src/ui/acionamento-screen.ts`: a tela do formulário. Monta tudo a partir do domínio com `h()` (texto sempre como nó
  de texto, nada de `innerHTML` com dado do usuário); cada alteração atualiza a prévia e avisa `onChange` **sem
  redesenhar**. Ids e `name` dos campos são os do modelo (o e2e preenche os dois com os mesmos seletores): não
  renomeie. Envio (`enviar` em app.ts): com fotos, no APK `enviarFotos(texto, JSON de base64)` (e copia o texto); no
  navegador `navigator.share` com arquivos, ou cai no link. Sem fotos: `abrirWhatsApp(url)` no APK, `window.open` no
  navegador.
- `src/fotos.ts`: fotos no IndexedDB (`ermita_acionamento`/`fotos`, índice `grupo`): `GRUPO_ATUAL` = formulário
  aberto; cada `Registro.id` = as fotos daquele acionamento (Finalizar move, Editar copia). Sem IndexedDB ficam só em
  memória. A abertura apaga grupos que o estado não conhece (`manterSoGrupos`); Finalizar grava o estado antes de
  mover as fotos (o app morto no meio deixa as fotos no formulário, não num grupo órfão). `src/imagem.ts` reduz para JPEG de até 1600 px, qualidade 0,8 (como o modelo), e `jpegParaPdf` lê o tamanho
  para o PDF.
- `src/pdf.ts`: idêntico ao exemplo `design/exemplo_Acionamento_de_Manutencao_dd-mm-aaaa.pdf` (só local, fora do git:
  tem dados reais). As medidas (fontes 10/8/9, colunas 52 e 82 mm, padding 1,6 mm, moldura da foto) foram tiradas
  dele: posição de cada texto igual a menos de 0,1 pt. Logo: `src/assets/energisa-pdf.png` (`pnpm logo`).
- `src/platform.ts`: ponte `window.ErmitaAndroid` (`saveFile`/`openFile`/`shareFile` → "" ou `salvo:<nome>` ou a
  mensagem de erro, `setSystemBars`, `installUpdate`, `abrirWhatsApp`, `enviarFotos`, `fotoPendente`), evento
  `ermita-update`, voltar `window.ermitaBack()`.
- `src/ui/feedback.ts` (balões `showToast` em `#toast-container`, janelas `openModal`/`confirmModal`) e `src/ui/dom.ts`
  (`btn(tom, tamanho)`, `botaoDoTopo`, `gradeBotoes`, `CALLOUT`): os do Prod. Botões só por `btn()`; tons do Prod
  (`primary`, `neutral`, `danger`, `accent`, `outline`, `perigo`, `topo`, `ghost`, `fechar`) + `whatsapp` e `foto`;
  tamanhos do Prod (`lg`, `md`, `sm`, `icon`) + `barra` (a altura dos botões da barra de baixo e das fotos no
  modelo). Exceção: o ✕ sobre a miniatura da foto (`.remover-foto`, desenho do modelo). Nada abaixo de 44 px de toque.
- `index.html`: o topo do Prod (`header.barra-app`: logo, título, selo de status, botões histórico, tema e
  claro/escuro). Abaixo de 420 px o logo encolhe e o ⚡ some; abaixo de 380 px o título fica só para leitor de tela.
- `src/theme.ts` + script no `<head>` do index.html: igual ao Prod (chaves `ermita_acionamento:estilo/theme`). Temas:
  `original` (**padrão**: os valores do modelo; logo numa plaqueta branca sobre a faixa azul) + os 6 do Prod
  (`moderno`, `floresta`, `sol-forte`, `win98`, `xp`, `win10`). Tema novo: id em `ESTILOS`, na regex do `<head>`,
  bloco em `styles.css` e em `tests/e2e/temas.spec.ts`.
- `src/styles.css`: `@layer base` = tema Original (valores exatos do modelo; único desvio: verde do WhatsApp
  #15803D em vez de #1FA855, por contraste 4,5:1 no sol) + tokens derivados para os temas do Prod. `@layer
  components` = peças do app (`.topo`, `.card`, `.chip`, `.q`, `.field`, `.barra-acoes`, `.thumb`, `.previa`).
  Depois, os blocos dos temas do Prod (copiados e podados: só ganchos que existem aqui). As peças do app usam os
  ganchos do Prod em vez de entrar nos seletores: a pílula é `chip escolha` (marcada = `.escolha:has(input:checked)`)
  e o Enviar WhatsApp leva `btn-primary`. `tests/e2e/temas.spec.ts` guarda a referência de estilos de cada tema.
- `src/update.ts`: igual ao Prod (consulta `releases/latest` ao abrir e ao voltar após 1 h; aviso no topo ou no
  rodapé; "Procurar atualização"). Só no APK.
- `android/`: Kotlin mínimo (AGP 8.7.3, Kotlin 2.0.21, minSdk 24, target 35), pacote `br.ermita.acionamento`.
  `MainActivity` serve `assets/www` por `WebViewAssetLoader` (sem as dependências opcionais do jsPDF:
  `scripts/unused-assets.mjs`); seletor de arquivos: `capture` → câmera (`TakePicture` em cache/camera via
  FileProvider, sem permissão CAMERA), senão Photo Picker. `ErmitaBridge`: envio ao WhatsApp (`ACTION_SEND_MULTIPLE`
  com ClipData; direto no pacote se só um WhatsApp estiver instalado, senão escolha), link wa.me e o PDF (MediaStore
  Downloads; cache/pdf + FileProvider para abrir e compartilhar). Regras puras testadas: `RegrasEnvio`,
  `RegrasAtualizacao`, `RegrasArquivo`. Permissões: INTERNET, REQUEST_INSTALL_PACKAGES e WRITE_EXTERNAL_STORAGE só
  até o Android 9 (Downloads).

## Publicação

Remoto `origin` = github.com/Bruno1991/Ermita_Acionamento_App (público: o atualizador consulta a API sem token).
O APK vai como asset da Release `v<versão>` com o nome exato `Acionamento-<versão>.apk` (`pnpm release`).
**Publicar uma Release entrega a atualização a todos os aparelhos.** O workflow `.github/workflows/ci.yml` roda
lint, testes unitários, build e e2e a cada push. Sem GitHub Pages: o app é só o APK.
