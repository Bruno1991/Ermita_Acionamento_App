import type { TurnoCompartilhado } from 'kit-campo/turno';
import { describe, expect, it } from 'vitest';
import { folhaServe, usarFolha } from '../../src/domain/folha';
import { acionamentoVazio } from '../../src/domain/formulario';

const med = { correntes: { A: '', B: '', C: '' }, neutro: '', tensoes: { A: '', B: '', C: '' }, tensoesFF: { AB: '', BC: '', CA: '' } };
const turno: TurnoCompartilhado = {
  equipe: 'EQ01',
  oss: [
    { numero: '900', tipo: 'COMERCIAL', utm: '20L 9 9', medicoes: med },
    { numero: '', tipo: 'OCORRENCIA', utm: '', medicoes: med },
    { numero: '123', tipo: 'OCORRENCIA', utm: '20L 400962 9031435', medicoes: med },
  ],
};

describe('usarFolha', () => {
  it('preenche o vazio com a equipe e a ocorrência mais recente com número (e a UTM dela)', () => {
    const { a, usados } = usarFolha(acionamentoVazio(), turno);
    expect(a).toMatchObject({ equipe: 'EQ01', ocorrencia: '123', endereco: 'UTM 20L 400962 9031435' });
    expect(usados).toEqual(['equipe', 'ocorrência 123', 'UTM']);
  });

  it('não troca o que o eletricista digitou nem muda o original', () => {
    const atual = { ...acionamentoVazio(), equipe: 'MINHA', endereco: 'Rua A' };
    const { a, usados } = usarFolha(atual, turno);
    expect(a).toMatchObject({ equipe: 'MINHA', ocorrencia: '123', endereco: 'Rua A' });
    expect(usados).toEqual(['ocorrência 123']);
    expect(atual.ocorrencia).toBe('');
  });

  it('sem ocorrência na Folha, só a equipe', () => {
    const { usados } = usarFolha(acionamentoVazio(), { equipe: 'EQ', oss: [turno.oss[0]!] });
    expect(usados).toEqual(['equipe']);
  });

  it('folhaServe: fora do hub (null) ou turno sem nada útil não mostra o botão', () => {
    expect(folhaServe(null)).toBe(false);
    expect(folhaServe({ equipe: '', oss: [turno.oss[0]!] })).toBe(false);
    expect(folhaServe(turno)).toBe(true);
  });
});
