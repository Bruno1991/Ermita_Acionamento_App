import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { guardarFoto, limparFotos, listarFotos, removerFoto } from '../../src/fotos';

const jpeg = (marca: string) => new Blob([marca], { type: 'image/jpeg' });

describe('fotos no IndexedDB', () => {
  it('guarda na ordem em que foram anexadas, remove uma e limpa tudo', async () => {
    const a = await guardarFoto(jpeg('a'));
    const b = await guardarFoto(jpeg('b'));
    const c = await guardarFoto(jpeg('c'));
    expect((await listarFotos()).map((f) => f.id)).toEqual([a.id, b.id, c.id]);
    expect(await (await listarFotos())[1]!.blob.text()).toBe('b');

    await removerFoto(b.id);
    expect((await listarFotos()).map((f) => f.id)).toEqual([a.id, c.id]);

    await limparFotos();
    expect(await listarFotos()).toEqual([]);
  });
});
