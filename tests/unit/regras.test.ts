import { describe, expect, it } from 'vitest';
import { acionamentoVazio, OUTRO } from '../../src/domain/formulario';
import { camposFaltando } from '../../src/domain/validacao';

describe('camposFaltando', () => {
  it('formulário vazio: os quatro obrigatórios, na ordem da tela', () => {
    expect(camposFaltando(acionamentoVazio())).toEqual(['ocorrencia', 'equipe', 'endereco', 'acesso']);
  });

  it('só espaços não conta como preenchido', () => {
    const a = { ...acionamentoVazio(), ocorrencia: '  ', equipe: 'E1', endereco: 'Rua', acesso: { opcao: 'Fácil acesso', outro: '', marcados: ['Fácil acesso'] } };
    expect(camposFaltando(a)).toEqual(['ocorrencia']);
  });

  it('acesso com várias marcadas e "Outro" sem texto: falta só o texto', () => {
    const base = { ...acionamentoVazio(), ocorrencia: '1', equipe: 'E1', endereco: 'Rua' };
    expect(camposFaltando({ ...base, acesso: { opcao: 'Fácil acesso', outro: '', marcados: ['Fácil acesso', 'Área privada'] } })).toEqual([]);
    expect(camposFaltando({ ...base, acesso: { opcao: 'Fácil acesso', outro: '', marcados: ['Fácil acesso', OUTRO] } })).toEqual(['acesso_outro']);
  });

  it('acesso "Outro": falta o texto do campo Outro, não a escolha', () => {
    const base = { ...acionamentoVazio(), ocorrencia: '1', equipe: 'E1', endereco: 'Rua' };
    expect(camposFaltando({ ...base, acesso: { opcao: OUTRO, outro: ' ', marcados: [OUTRO] } })).toEqual(['acesso_outro']);
    expect(camposFaltando({ ...base, acesso: { opcao: OUTRO, outro: 'Barco', marcados: [OUTRO] } })).toEqual([]);
  });

  it('opcionais (casos, confirmações, rede, fotos...) não bloqueiam', () => {
    const a = { ...acionamentoVazio(), ocorrencia: '1', equipe: 'E1', endereco: 'Rua', acesso: { opcao: 'Área privada', outro: '', marcados: ['Área privada'] } };
    expect(camposFaltando(a)).toEqual([]);
  });
});
