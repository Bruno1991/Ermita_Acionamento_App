import { expect, test } from '@playwright/test';
import { APARENCIAS, semAnimacao, violacoes } from 'kit-campo/e2e';

/** Auditoria de acessibilidade (axe) em todos os temas, claro e escuro: contraste, rótulos, nomes de botão... */


for (const { estilo, tema, nome } of APARENCIAS) {
  test(`acessibilidade do tema ${nome}: sem violações`, async ({ page }) => {
    await page.addInitScript(
      ([estilo, tema]) => {
        if (sessionStorage.getItem('semeado')) return;
        sessionStorage.setItem('semeado', '1');
        // Um acionamento no histórico (PDF não baixado), para auditar a janela do histórico com os botões.
        const dados = { ocorrencia: '1200008', equipe: 'RO-PVH-07', endereco: 'Rua A', acesso: { opcao: 'Fácil acesso', outro: '', marcados: ['Fácil acesso'] } };
        const registro = { id: 'r1', dados, finalizadoEm: '2026-12-10T10:00:00.000Z', baixadaEm: '', fotos: 0 };
        localStorage.setItem('ferramentas:acionamento:v1', JSON.stringify({ versao: 1, rascunho: {}, historico: [registro], reaberta: null }));
        localStorage.setItem('ferramentas:estilo', estilo);
        localStorage.setItem('ferramentas:theme', tema);
      },
      [estilo, tema] as const,
    );
    await page.goto('/');
    await semAnimacao(page);

    // Opções marcadas (incluindo Sim/Não/N/A), "Outro" aberto, obrigatórios em vermelho e o aviso na tela.
    for (const [name, value] of [['caso', 'Poste'], ['q0', 'Sim'], ['q1', 'Não'], ['q2', 'N/A'], ['rede_primaria', '__outro']]) {
      await page.locator(`[data-grupo="${name}"][data-valor="${value}"]`).click();
    }
    await page.locator('details summary').click();
    await page.locator('#btn-finalizar').click();
    await expect(page.locator('.balao')).toBeVisible();
    const achadas = await violacoes(page, 'formulário');

    await page.getByRole('button', { name: 'Últimos acionamentos' }).click();
    await expect(page.getByTestId('registro')).toHaveCount(1);
    achadas.push(...(await violacoes(page, 'histórico')));
    await page.getByRole('button', { name: 'Fechar' }).last().click();

    await page.getByRole('button', { name: 'Escolher o tema' }).click();
    achadas.push(...(await violacoes(page, 'janela de temas')));
    expect(achadas).toEqual([]);
  });
}
