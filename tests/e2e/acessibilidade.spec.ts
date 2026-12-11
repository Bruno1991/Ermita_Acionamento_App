import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Auditoria de acessibilidade (axe) em todos os temas, claro e escuro: contraste, rótulos, nomes de botão... */

const ESTILOS = ['original', 'moderno', 'floresta', 'sol-forte', 'win98', 'xp', 'win10'] as const;

for (const estilo of ESTILOS) {
  for (const tema of ['light', 'dark'] as const) {
    test(`acessibilidade do tema ${estilo} (${tema === 'light' ? 'claro' : 'escuro'}): sem violações`, async ({ page }) => {
      await page.addInitScript(
        ([estilo, tema]) => {
          localStorage.setItem('ermita_acionamento:estilo', estilo);
          localStorage.setItem('ermita_acionamento:theme', tema);
        },
        [estilo, tema] as const,
      );
      await page.route('https://api.github.com/**', (route) => route.abort());
      await page.goto('/');
      await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
      const violacoes = async (tela: string) =>
        (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${tela}: ${v.id} (${v.impact}) em ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

      // Opções marcadas (incluindo Sim/Não/N/A), "Outro" aberto, obrigatórios em vermelho e o aviso na tela.
      for (const [name, value] of [['caso', 'Poste'], ['q0', 'Sim'], ['q1', 'Não'], ['q2', 'N/A'], ['rede_primaria', '__outro']]) {
        await page.locator('label').filter({ has: page.locator(`input[name="${name}"][value="${value}"]`) }).click();
      }
      await page.locator('details summary').click();
      await page.locator('#btnEnviar').click();
      await expect(page.locator('#toast')).toHaveClass(/show/);
      const achadas = await violacoes('formulário');

      await page.getByRole('button', { name: 'Escolher o tema' }).click();
      achadas.push(...(await violacoes('janela de temas')));
      expect(achadas).toEqual([]);
    });
  }
}
