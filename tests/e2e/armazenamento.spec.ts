import { expect, test, type Page } from '@playwright/test';

const CHAVE = 'ferramentas:acionamento:v1';

/** O número da gravação que está no espelho do IndexedDB (0 = nada). */
const seqDoEspelho = (page: Page) =>
  page.evaluate(
    (chave) =>
      new Promise<number>((ok) => {
        const r = indexedDB.open('ferramentas');
        r.onsuccess = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('estado')) return ok(0);
          const g = db.transaction('estado').objectStore('estado').get(chave);
          g.onsuccess = () => ok((g.result as { seq?: number } | undefined)?.seq ?? 0);
          g.onerror = () => ok(0);
        };
        r.onerror = () => ok(0);
      }),
    CHAVE,
  );

test('app morto antes de o localStorage ir para o disco: o espelho do IndexedDB devolve o último passo', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ocorrencia').fill('2026123');
  const antes = await page.evaluate((c) => ({ json: localStorage.getItem(c)!, seq: localStorage.getItem(`${c}:seq`)! }), CHAVE);
  await page.locator('#equipe').fill('CACPL84');
  const seq = Number(await page.evaluate((c) => localStorage.getItem(`${c}:seq`), CHAVE));
  await expect.poll(() => seqDoEspelho(page)).toBe(seq);
  // O localStorage volta ao passo anterior, como se o Chrome não tivesse gravado em disco.
  await page.evaluate(({ c, a }) => {
    localStorage.setItem(c, a.json);
    localStorage.setItem(`${c}:seq`, a.seq);
  }, { c: CHAVE, a: antes });
  await page.reload();
  await expect(page.locator('#ocorrencia')).toHaveValue('2026123');
  await expect(page.locator('#equipe')).toHaveValue('CACPL84');
});

test('volta de versão: o estado de uma versão mais nova (ilegível aqui) fica guardado à parte, não é perdido', async ({ page }) => {
  const novo = JSON.stringify({ versao: 2, rascunho: { ocorrencia: 'DA VERSÃO NOVA' }, historico: [], reaberta: null });
  await page.addInitScript(({ c, json }) => {
    if (!sessionStorage.getItem('semeado')) {
      sessionStorage.setItem('semeado', '1');
      localStorage.setItem(c, json);
    }
  }, { c: CHAVE, json: novo });
  await page.goto('/');
  await expect(page.locator('#ocorrencia')).toHaveValue('');
  await page.locator('#ocorrencia').fill('42');
  expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE)).toContain('"ocorrencia":"42"');
  expect(await page.evaluate((c) => localStorage.getItem(`${c}:ilegivel`), CHAVE)).toBe(novo);
  await page.reload();
  await expect(page.locator('#ocorrencia')).toHaveValue('42');
  expect(await page.evaluate((c) => localStorage.getItem(`${c}:ilegivel`), CHAVE)).toBe(novo);
});
