import { expect, test, type Page } from '@playwright/test';
import { ponte } from 'kit-campo/e2e';

const TURNO = {
  equipe: 'CACPL84',
  oss: [
    { numero: '2026123', tipo: 'OCORRENCIA', utm: '20L 621329 8702724' },
    { numero: '', tipo: 'OCORRENCIA', utm: '20L 667392 8737664' },
    { numero: '555', tipo: 'OCORRENCIA', utm: '' },
    { numero: '900', tipo: 'COMERCIAL', utm: '20L 1 1' },
  ],
};
const comTurno = (page: Page) => page.addInitScript((t) => localStorage.setItem('ferramentas:turno', t), JSON.stringify(TURNO));
/** No hub o número só abre com "Outro (digitar)" na lista da Folha. */
async function digitar(page: Page, numero: string) {
  await page.locator('#ocorrencia-folha').selectOption({ label: 'Outro (digitar)' });
  await page.locator('#ocorrencia').fill(numero);
}

test('no hub: a equipe vem da Folha e a ocorrência escolhida na lista traz o número e a UTM', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await expect(page.locator('#equipe')).toHaveValue('CACPL84');
  const lista = page.locator('#ocorrencia-folha');
  await expect(lista.locator('option')).toHaveText(['Escolher da Folha de Produção…', '2026123', 'S/N · 20L 667392 8737664', '555', 'Outro (digitar)']);
  await expect(page.locator('#ocorrencia')).toBeHidden(); // uma lista só: o campo abre com "Outro" ou numa S/N
  await page.getByRole('button', { name: 'Finalizar acionamento' }).click();
  await expect(page.locator('#ocorrencia')).toHaveClass(/faltando/);
  await expect(lista).toHaveClass(/faltando/);
  await lista.selectOption({ label: '2026123' });
  await expect(page.locator('#ocorrencia')).toHaveValue('2026123');
  await expect(page.locator('#ocorrencia')).toBeHidden();
  await expect(page.locator('#endereco')).toHaveValue('20L 621329 8702724');
  await expect(page.locator('#ocorrencia')).not.toHaveClass(/faltando/);
  await expect(page.locator('#preview')).toContainText('2026123');
  // Sem UTM na Folha: a UTM da escolhida antes sai e o endereço fica para digitar.
  await lista.selectOption({ label: '555' });
  await expect(page.locator('#endereco')).toHaveValue('');
  // S/N: traz a UTM e o número fica para digitar.
  await lista.selectOption({ label: 'S/N · 20L 667392 8737664' });
  await expect(page.locator('#ocorrencia')).toHaveValue('');
  await expect(page.locator('#ocorrencia')).toBeFocused();
  await expect(page.locator('#endereco')).toHaveValue('20L 667392 8737664');
  await page.locator('#ocorrencia').fill('2026999');
  await page.locator('#ocorrencia').blur();
  await expect(lista).toHaveValue('1');
  await page.reload();
  await expect(page.locator('#ocorrencia')).toHaveValue('2026999');
  await expect(lista).toHaveValue('1'); // a S/N volta escolhida pela UTM no endereço
  await page.locator('#ocorrencia').fill('555');
  await page.locator('#ocorrencia').blur();
  await expect(lista.locator('option:checked')).toHaveText('555');
  await page.reload();
  await expect(page.locator('#ocorrencia')).toHaveValue('555');
  await expect(lista.locator('option:checked')).toHaveText('555');
  await expect(page.locator('#equipe')).toHaveValue('CACPL84');
});

test('o endereço digitado fica; digitar o número de uma ocorrência da lista traz a UTM dela', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await page.locator('#endereco').fill('Rua X, após a ponte');
  await page.locator('#ocorrencia-folha').selectOption({ label: 'S/N · 20L 667392 8737664' });
  await expect(page.locator('#endereco')).toHaveValue('Rua X, após a ponte\n20L 667392 8737664');
  await page.locator('#ocorrencia').fill('2026123');
  await page.locator('#ocorrencia').blur();
  await expect(page.locator('#ocorrencia-folha')).toHaveValue('0');
  await expect(page.locator('#endereco')).toHaveValue('Rua X, após a ponte\n20L 621329 8702724');
});

test('na correção de um acionamento do histórico, a equipe dele não é trocada pela da Folha', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await page.locator('#equipe').fill('');
  await digitar(page, '111');
  await page.locator('#endereco').fill('Linha 45');
  await page.locator('[data-grupo="acesso"][data-valor="Fácil acesso"]').click();
  await page.locator('#btn-finalizar').click();
  await expect(page.locator('#equipe')).toHaveClass(/faltando/);
  await page.locator('#equipe').fill('DAQUELE-DIA');
  await page.locator('#btn-finalizar').click();
  await page.getByRole('button', { name: 'Fechar' }).last().click();
  await expect(page.locator('#equipe')).toHaveValue('CACPL84'); // novo acionamento: a da Folha
  await page.getByRole('button', { name: 'Últimos acionamentos' }).click();
  await page.getByRole('dialog').getByTestId('registro').getByRole('button', { name: 'Editar' }).click();
  await page.getByRole('button', { name: 'Editar acionamento' }).click();
  await expect(page.locator('#equipe')).toHaveValue('DAQUELE-DIA');
});

test('a equipe digitada não é trocada pela da Folha', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await page.locator('#equipe').fill('OUTRA');
  await page.reload();
  await expect(page.locator('#equipe')).toHaveValue('OUTRA');
});

test('escolher uma S/N não apaga o número já digitado', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await digitar(page, '777');
  await page.locator('#ocorrencia-folha').selectOption({ label: 'S/N · 20L 667392 8737664' });
  await expect(page.locator('#ocorrencia')).toHaveValue('777');
  await expect(page.locator('#endereco')).toHaveValue('20L 667392 8737664');
});

test('trocar a ocorrência da lista por "Outro" tira o número e a UTM dela', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await page.locator('#endereco').fill('Rua X');
  await page.locator('#ocorrencia-folha').selectOption({ label: '2026123' });
  await expect(page.locator('#endereco')).toHaveValue('Rua X\n20L 621329 8702724');
  await page.locator('#ocorrencia-folha').selectOption({ label: 'Outro (digitar)' });
  await expect(page.locator('#ocorrencia')).toBeVisible();
  await expect(page.locator('#ocorrencia')).toHaveValue('');
  await expect(page.locator('#ocorrencia')).toBeFocused();
  await expect(page.locator('#endereco')).toHaveValue('Rua X');
  await page.locator('#ocorrencia').fill('2026124');
  await page.reload();
  await expect(page.locator('#ocorrencia-folha')).toHaveValue('outro'); // número fora da lista volta com "Outro"
  await expect(page.locator('#ocorrencia')).toHaveValue('2026124');
});

test('digitar e apagar num acionamento novo não trava o Editar do histórico (a equipe da Folha não conta)', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await digitar(page, '111');
  await page.locator('#endereco').fill('Linha 45');
  await page.locator('[data-grupo="acesso"][data-valor="Fácil acesso"]').click();
  await page.locator('#btn-finalizar').click();
  await page.getByRole('button', { name: 'Fechar' }).last().click();
  await digitar(page, '9');
  await page.locator('#ocorrencia').fill('');
  await page.getByRole('button', { name: 'Últimos acionamentos' }).click();
  await page.getByRole('dialog').getByTestId('registro').getByRole('button', { name: 'Editar' }).click();
  await page.getByRole('button', { name: 'Editar acionamento' }).click();
  await expect(page.locator('#ocorrencia')).toHaveValue('111');
});

test('turno novo com outra equipe: o acionamento vazio recebe a equipe nova (a antiga não fica presa)', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await digitar(page, '1');
  await page.locator('#ocorrencia').fill('');
  await expect(page.locator('#equipe')).toHaveValue('CACPL84');
  await page.addInitScript((t) => localStorage.setItem('ferramentas:turno', t), JSON.stringify({ ...TURNO, equipe: 'CACPL99' }));
  await page.reload();
  await expect(page.locator('#equipe')).toHaveValue('CACPL99');
  // Com algo digitado, a equipe que já estava fica (é a daquele acionamento).
  await digitar(page, '42');
  await page.addInitScript((t) => localStorage.setItem('ferramentas:turno', t), JSON.stringify({ ...TURNO, equipe: 'CACPL11' }));
  await page.reload();
  await expect(page.locator('#equipe')).toHaveValue('CACPL99');
});

test('fora do hub não há lista nem equipe da Folha', async ({ page }) => {
  await comTurno(page);
  await page.goto('/');
  await expect(page.locator('#ocorrencia')).toBeVisible();
  await expect(page.locator('#ocorrencia-folha')).toHaveCount(0);
  await expect(page.locator('#equipe')).toHaveValue('');
});
