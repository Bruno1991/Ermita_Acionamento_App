# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Acionamento: o eletricista preenche o Acionamento de Manutenção e envia texto + fotos pelo WhatsApp. APK Android
(WebView com o build web), 100% offline exceto o envio e a atualização. Nome do projeto/repositório
`Ermita_Acionamento_App`, nome do app "Acionamento", dono "Ermita App" (rodapé "© Ermita App"). Textos, docs e
commits em pt-BR. Referência obrigatória de desenho e de funcionalidade: `design/acionamento-manutencao-pagina.html` (o
modelo original); temas e atualizador vêm do `C:\dev\Ferracine_Prod` (mesmos padrões).

## Comandos

`pnpm lint` · `pnpm test` (Vitest, `tests/unit`, ambiente node; fotos com fake-indexeddb) · `pnpm test:android`
(JUnit) · `pnpm build` · `pnpm test:e2e` (Playwright contra `pnpm preview :4173`, Chrome, Pixel 7; rode `pnpm build`
antes) · `pnpm check` (tudo, antes de commitar) · `pnpm apk` (release/Acionamento-<versão>.apk) · `pnpm icons` ·
`pnpm release`. Um arquivo de teste: `pnpm test mensagem` / `pnpm test:e2e formulario`.

APK: JDK 17 em `C:\dev\jdk-17.0.2` (os scripts usam se `JAVA_HOME` faltar), SDK em `android/local.properties` (fora
do git). Assinatura: `C:\dev\.secrets\ermita-acionamento-release.jks` + `ERMITA_ACIONAMENTO_KEYSTORE_FILE/_PASSWORD`,
`ERMITA_ACIONAMENTO_KEY_ALIAS/_KEY_PASSWORD` no `C:\dev\.env` (lidas pelo `android/app/build.gradle.kts`). Perder a
chave impede atualizar os aparelhos. Versão do APK = `package.json` (versionCode = major·10000 + minor·100 + patch).
Teste no A23: `adb -s RX8TA06NC3W install -r release/Acionamento-*.apk` (print antes de cada toque).

## Arquitetura

- `src/domain/` é puro (sem DOM, sem storage):
  - `formulario.ts`: listas e textos do modelo, na ordem dele (casos, perguntas, acessos, redes, bitolas). `OUTRO`
    (`__outro`) = opção "Outro": vale o texto digitado (`valorEscolha`); o texto fica guardado mesmo com outra opção.
  - `mensagem.ts`: `montarMensagem`, **byte a byte igual ao modelo** (o e2e compara com o HTML original). Marcados
    saem na ordem da tela, não na do toque.
  - `validacao.ts`: obrigatórios na ordem da tela (ocorrência, equipe, endereço, acesso; "Outro" sem texto →
    `acesso_outro`).
  - `whatsapp.ts`: `https://wa.me/<dígitos>?text=...`.
  - `dados.ts`: rascunho `{versao: 1, dados}` lido campo a campo (`LEITORES`: campo novo em `Acionamento` sem leitor
    não compila). Mudança incompatível: suba `RASCUNHO_VERSAO` e converta.
  - `update.ts`: regras do atualizador (igual ao Prod; repositório e prefixo do APK daqui).
- `src/ui/tela.ts`: a tela única. Monta o formulário a partir do domínio com `h()` (texto sempre como nó de texto,
  nada de `innerHTML` com dado do usuário); cada alteração atualiza o estado, a prévia e o rascunho
  (`ermita_acionamento:rascunho`, via `src/armazenamento.ts`, o localStorage protegido) **sem redesenhar**. Ids e `name` dos campos são os do modelo (o e2e preenche os dois
  com os mesmos seletores): não renomeie. "Limpar" remonta tudo e guarda só o `fone`.
- `src/fotos.ts`: fotos no IndexedDB (`ermita_acionamento`/`fotos`, chave `id`, ordem por `ordem`), para sobreviver
  ao Android fechar o app (câmera, WhatsApp). Sem IndexedDB ficam só em memória. `src/imagem.ts` reduz para JPEG de
  até 1600 px, qualidade 0,8 (como o modelo).
- Envio (`enviar` em tela.ts): obrigatórios → com fotos, no APK `enviarFotos(texto, JSON de base64)` (e copia o
  texto); no navegador `navigator.share` com arquivos, ou cai no link. Sem fotos: `abrirWhatsApp(url)` no APK,
  `window.open` no navegador.
- `src/platform.ts`: ponte `window.ErmitaAndroid` (`setSystemBars`, `installUpdate`, `abrirWhatsApp`,
  `enviarFotos`, `fotoPendente`), evento `ermita-update`, voltar `window.ermitaBack()` (fecha a janela aberta).
- `src/theme.ts` + script no `<head>` do index.html: igual ao Prod (chaves `ermita_acionamento:estilo/theme`). Temas:
  `original` (**padrão**: os valores do modelo) + os 6 do Prod (`moderno`, `floresta`, `sol-forte`, `win98`, `xp`,
  `win10`). Tema novo: id em `ESTILOS`, na regex do `<head>` e bloco em `styles.css`.
- `src/styles.css`: `@layer base` = tema Original (valores exatos do modelo; único desvio: verde do WhatsApp
  #15803D em vez de #1FA855, por contraste 4,5:1 no sol) + tokens derivados para os temas do Prod
  (`[data-estilo]:not([data-estilo='original'])`: `--line`, `--chip`, `--topo`...). `@layer components` = peças do app
  (`.topo`, `.card`, `.chip`, `.q`, `.field`, `.barra-acoes`, `.toast`, `.thumb`, `.previa`). Depois, os blocos dos
  temas do Prod (copiados e podados: só ganchos que existem aqui) e os ganchos deste app nos temas Windows. As peças
  do app usam os ganchos do Prod em vez de entrar nos seletores: a pílula é `chip escolha` (marcada =
  `.escolha:has(input:checked)`, o `[aria-pressed]` do Prod) e o Enviar WhatsApp leva `btn-primary`.
- Botões: só por `btn(tom, tamanho)` (ui/dom.ts); tons `primary`, `neutral`, `danger`, `perigo`, `whatsapp`, `foto`,
  `topo`, `ghost`, `fechar`. Nada abaixo de 44 px de toque.
- `src/update.ts`: igual ao Prod (consulta `releases/latest` ao abrir e ao voltar após 1 h; aviso no topo ou no
  rodapé; "Procurar atualização"). Só no APK.
- `android/`: Kotlin mínimo (AGP 8.7.3, Kotlin 2.0.21, minSdk 24, target 35), pacote `br.ermita.acionamento`.
  `MainActivity` serve `assets/www` por `WebViewAssetLoader`; seletor de arquivos: `capture` → câmera
  (`TakePicture` em cache/camera via FileProvider, sem permissão CAMERA), senão Photo Picker. `ErmitaBridge`: envio
  ao WhatsApp (`ACTION_SEND_MULTIPLE` com ClipData; direto no pacote se só um WhatsApp estiver instalado, senão
  escolha) e link wa.me. Regras puras testadas: `RegrasEnvio`, `RegrasAtualizacao`. Permissões: só INTERNET e
  REQUEST_INSTALL_PACKAGES.

## Publicação

Remoto `origin` = github.com/Bruno1991/Ermita_Acionamento_App (público: o atualizador consulta a API sem token).
O APK vai como asset da Release `v<versão>` com o nome exato `Acionamento-<versão>.apk` (`pnpm release`).
**Publicar uma Release entrega a atualização a todos os aparelhos.** O workflow `.github/workflows/ci.yml` roda
lint, testes unitários, build e e2e a cada push.
