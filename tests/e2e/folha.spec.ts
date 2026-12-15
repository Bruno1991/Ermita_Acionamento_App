import { expect, test } from '@playwright/test';
import { ponte } from 'kit-campo/e2e';

const med = { correntes: { A: '', B: '', C: '' }, neutro: '', tensoes: { A: '', B: '', C: '' }, tensoesFF: { AB: '', BC: '', CA: '' } };
const TURNO = { equipe: 'EQ RO-07', oss: [{ numero: '2026123', tipo: 'OCORRENCIA', utm: '20L 400962 9031435', medicoes: med }] };

const comTurno = (page: import('@playwright/test').Page) => page.addInitScript((t) => localStorage.setItem('ferramentas:turno', t), JSON.stringify(TURNO));

test('no hub: "Usar dados da Folha" preenche só o vazio e tira a marca de faltando', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await page.locator('#endereco').fill('Linha 45');
  await page.getByRole('button', { name: 'Finalizar acionamento' }).click();
  await expect(page.locator('#ocorrencia')).toHaveClass(/faltando/);
  await page.locator('#btn-usar-folha').click();
  await expect(page.locator('#ocorrencia')).toHaveValue('2026123');
  await expect(page.locator('#equipe')).toHaveValue('EQ RO-07');
  await expect(page.locator('#endereco')).toHaveValue('Linha 45');
  await expect(page.locator('#ocorrencia')).not.toHaveClass(/faltando/);
  await expect(page.locator('#preview')).toContainText('2026123');
  await page.reload();
  await expect(page.locator('#equipe')).toHaveValue('EQ RO-07'); // foi para o rascunho gravado
});

test('fora do hub o botão não aparece, mesmo com a chave', async ({ page }) => {
  await comTurno(page);
  await page.goto('/');
  await expect(page.locator('#ocorrencia')).toBeVisible();
  await expect(page.locator('#btn-usar-folha')).toHaveCount(0);
});
