# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

App Android "Acionamento" (dono: Ermita App). **Este repositório é a origem do app**: daqui sai o APK separado e também o módulo
que aparece no hub Ferramentas de Campo (`../s_HFC_App`). Textos, docs e commits em pt-BR. **Publicar (push, Release) só com
OK do usuário**: uma Release chega a todos os celulares, pelo app separado e pelo hub.

## Comandos

```
pnpm dev
pnpm check                            # tipos, testes, build e telas
pnpm test storage                     # um arquivo de teste
pnpm exec playwright test -g "..."    # telas: rodam contra o dist/, faça o build antes
pnpm apk                              # release/Acionamento-X.Y.Z.apk
pnpm exec kit publicacao              # depois do apk: o módulo para o hub e o publicacao.json assinado
pnpm release "o que mudou"            # sobe a versão, confere, commit, push e Release com os três arquivos
```

## Estrutura

- `src/`: só o que é deste app. Tela, botões, temas, PDF, histórico, atualizador e o projeto Android vêm do `kit-campo`
  (`vendor/`), cuja origem é `../s_HFC_App/kit`: mude lá e rode `pnpm kit:enviar` no hub, nunca em `vendor/` ou `node_modules/`.
- `app.json`: nome, dono, repositório, pacote Android e `cascaMin` (a versão mínima do hub). A versão é a do `package.json`.
- O mesmo build roda no hub e no APK separado: `noHub` (`kit-campo/platform`) diz onde está.
- `android/` é gerado a cada `pnpm apk`: não edite.

## Regras

- O hub pode voltar sozinho à versão anterior deste módulo: formato gravado novo tem de ser legível pela anterior.
- `src/migrar.ts` traz os dados da versão 1.0 (outras chaves e bancos), tudo ou nada, antes de abrir a tela (`src/tela.ts`).
- `design/*.pdf` tem dados reais de campo: nunca vai para o git.
- No hub (`kit-campo/turno`), a equipe vem do cabeçalho da Folha e, acima do número da ocorrência, a lista das ocorrências
  da Folha (`campoOcorrencia`, do kit) preenche o número e a UTM no endereço; OS sem número traz só a UTM. Fora do hub não há lista.

Assinatura: variáveis `ERMITA_ACIONAMENTO_*` em `C:\dev\.env`, chave em `C:\dev\.secrets`; as publicações usam a chave do hub. **Perder
a chave impede atualizar os celulares.**
