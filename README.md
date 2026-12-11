# Acionamento (Ermita_Acionamento_App)

App Android para o eletricista preencher em campo o **Acionamento de Manutenção** e mandar tudo pelo
**WhatsApp**: o texto já formatado e as fotos juntos. Funciona **sem internet**. O formulário e as fotos ficam
guardados no próprio celular, e cada acionamento finalizado fica no histórico com o **PDF** pronto para baixar,
abrir ou compartilhar. Nada sai do aparelho a não ser pelo WhatsApp ou pelo PDF que você compartilhar. A internet só
é usada para enviar a mensagem e para o app se atualizar.

**Instalar:** baixe o `Acionamento-<versão>.apk` em
[Releases](https://github.com/Bruno1991/Ermita_Acionamento_App/releases/latest) e instale. Na primeira vez, o
Android pede para permitir "instalar apps desconhecidos". Depois disso, o próprio app avisa quando sair versão nova.

## Como funciona

1. **Tipo de caso:** Vegetação, Condutor, Isolador, Poste e Transformador. Pode marcar mais de um.
2. **Em todos os casos confirmar:** cinco perguntas, respondidas com Sim, Não ou N/A.
3. **Dados do serviço:** número da ocorrência, equipe, endereço e como chegar, condição de acesso (os quatro são
   obrigatórios, marcados com `*`) e meio de comunicação no local.
4. **Rede:** tipo de rede primária, bitola e tipo de rede secundária. Em todas há "Outro", para digitar.
5. **Serviço:** o que foi identificado, o que deve ser feito e o material necessário.
6. **Fotos:** "Tirar foto" abre a câmera e "Anexar da galeria" abre as fotos do celular. As fotos são reduzidas
   para no máximo 1600 px, o que deixa o envio leve.
7. **Envio:** o número do WhatsApp de destino é opcional e fica salvo no aparelho. "Ver prévia da mensagem" mostra o
   texto exato que será enviado.
8. **Finalizar acionamento:** confere os obrigatórios e guarda o acionamento, com as fotos, no histórico. O
   formulário volta em branco, com o número do WhatsApp.

A barra de baixo tem três botões:

- **Limpar:** apaga as respostas e as fotos, depois de confirmar. O número do WhatsApp continua.
- **Copiar:** copia a mensagem.
- **Enviar WhatsApp:** confere os campos obrigatórios antes de enviar.
  - O que faltar fica marcado em vermelho e o app avisa.
  - Sem fotos, abre o WhatsApp com o texto pronto: direto na conversa, se houver número, ou na escolha do contato.
  - Com fotos, manda as fotos e o texto juntos para o WhatsApp, e o texto também vai para a área de transferência.

**Topo** (o mesmo arranjo do Ferracine Prod): logo, título e três botões.

- **Histórico** (relógio): os 10 últimos acionamentos finalizados. Cada um tem:
  - **Baixar PDF:** vai para Downloads. Até baixar, o item mostra "PDF não baixado".
  - **Abrir PDF:** abre no leitor do celular.
  - **Compartilhar:** abre o compartilhamento do Android com o PDF.
  - **Editar:** o acionamento volta ao formulário, com as fotos, para corrigir. Ao finalizar, o corrigido toma o
    lugar do original. "Limpar" durante a correção descarta a correção e devolve o original ao histórico. Só fica
    disponível com o formulário vazio.
  - **Excluir:** tira o acionamento do histórico, depois de confirmar.
  - Com o histórico cheio, o mais antigo sai ao finalizar um novo; se o PDF dele não foi baixado, o app avisa antes.
- **Tema** (paleta): o padrão é o visual original do formulário, e há também os 6 temas do Ferracine Prod: Safira &
  Violeta, Esmeralda & Ouro, Alto Contraste, Windows 98, XP e 10.
- **Claro/escuro** (lua): sem escolha, o app segue o celular.

**PDF** (`Acionamento_de_Manutencao_dd-mm-aaaa.pdf`): igual ao modelo da Energisa. A folha 1 tem o logo, "Gerado em"
e a tabela ITEM | RESPOSTA com os 22 itens; depois vem uma folha por foto. Toda folha leva a ocorrência e "FOLHA
n/N" no rodapé.

## Desenvolvimento

Requisitos: Node 22+, pnpm 11, o Chrome instalado (testes de ponta a ponta) e, para o APK, o JDK 17 e o Android SDK
(plataforma 35).

```bash
pnpm install
pnpm dev            # Vite em 0.0.0.0:5173 (no navegador o envio usa o compartilhamento web)
pnpm lint           # tsc --noEmit (strict)
pnpm test           # Vitest: regras do formulário, mensagem, estado e histórico, PDF, fotos, atualização
pnpm test:android   # JUnit: regras do atualizador, do envio e dos arquivos (PDF)
pnpm build          # dist/
pnpm test:e2e       # Playwright contra o build: fidelidade ao original, histórico e PDF, APK simulado, temas, axe
pnpm check          # tudo acima, na ordem: rode antes de commitar
pnpm apk            # build + APK assinado em release/Acionamento-<versão>.apk
pnpm icons          # regenera ícones (web e APK) a partir de design/icon.svg
pnpm release        # sobe a versão, check, APK, commit, push e Release no GitHub
```

O modelo de onde o app saiu está em `design/acionamento-manutencao-pagina.html`. O teste
`tests/e2e/formulario.spec.ts` preenche o modelo e o app do mesmo jeito e exige que a mensagem dos dois seja
idêntica. O PDF segue o exemplo `design/exemplo_Acionamento_de_Manutencao_dd-mm-aaaa.pdf`, que fica só no
computador de desenvolvimento (fora do git: tem fotos e dados reais de campo). O logo do PDF é
`src/assets/energisa.svg`, convertido em PNG por `pnpm logo`.

Estrutura (a mesma do Ferracine Prod):

```
src/
  main.ts            entrada: tema, espelho do estado, app, atualizador
  app.ts             controlador: estado, tela, histórico, PDF (baixar/abrir/compartilhar), voltar do Android
  storage.ts         estado no localStorage (esquemas campo a campo) + espelho.ts (cópia no IndexedDB)
  fotos.ts           fotos no IndexedDB, por grupo: o formulário aberto e cada acionamento do histórico
  pdf.ts             PDF (jsPDF + autotable, carregado só quando preciso)
  platform.ts        ponte com o Android (window.ErmitaAndroid)
  theme.ts update.ts imagem.ts copiar.ts
  domain/            regras puras: formulário, mensagem, validação, relatório do PDF, tipos, atualização
  ui/                dom.ts (botões e peças), feedback.ts (balões e janelas), acionamento-screen.ts, historico.ts
tests/unit           Vitest     tests/e2e   Playwright
android/             WebView + ponte Kotlin     scripts/   APK, Release, ícones, logo
design/              referências: o HTML original, o logo, o ícone (e o PDF de exemplo, local)
```

### APK e atualização

- O APK é uma WebView com o mesmo build web, servida de dentro do pacote: abre sem internet.
- A ponte Android (`ErmitaBridge.kt`) abre o WhatsApp, envia as fotos e entrega o PDF: salva em Downloads, abre no
  leitor e compartilha.
- A câmera e a galeria vêm do seletor de arquivos da `MainActivity`. A câmera usa o app de câmera do celular, sem a
  permissão CAMERA, e a galeria usa o seletor de fotos do Android, sem permissão de armazenamento.
- A cada abertura, o app consulta a última Release do repositório. Se houver versão maior com o APK anexado
  (`Acionamento-X.Y.Z.apk`), mostra o aviso **Atualizar**.
- O Android só instala por cima um APK assinado com a mesma chave. A chave fica fora do repositório, em
  `C:\dev\.secrets`, e as variáveis `ERMITA_ACIONAMENTO_*` ficam em `C:\dev\.env`. Sem essa chave não há como
  atualizar os aparelhos.

## Créditos

Dono do app: **Ermita App**. Desenvolvimento: Elias Bruno Silva e Claude Code. Os temas e o mecanismo de atualização
vêm do Ferracine Prod.

As fontes dos temas Windows são WIN95FA, PT Sans e Selawik, todas com a licença SIL OFL 1.1. Os ícones são do
Lucide (ISC).
