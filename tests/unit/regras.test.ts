import { describe, expect, it } from 'vitest';
import { gravarRascunho, lerRascunho } from '../../src/domain/dados';
import { acionamentoVazio, OUTRO } from '../../src/domain/formulario';
import { camposFaltando } from '../../src/domain/validacao';
import { linkWhatsApp, soDigitos } from '../../src/domain/whatsapp';

describe('camposFaltando', () => {
  it('formulário vazio: os quatro obrigatórios, na ordem da tela', () => {
    expect(camposFaltando(acionamentoVazio())).toEqual(['ocorrencia', 'equipe', 'endereco', 'acesso']);
  });

  it('só espaços não conta como preenchido', () => {
    const a = { ...acionamentoVazio(), ocorrencia: '  ', equipe: 'E1', endereco: 'Rua', acesso: { opcao: 'Fácil acesso', outro: '' } };
    expect(camposFaltando(a)).toEqual(['ocorrencia']);
  });

  it('acesso "Outro": falta o texto do campo Outro, não a escolha', () => {
    const base = { ...acionamentoVazio(), ocorrencia: '1', equipe: 'E1', endereco: 'Rua' };
    expect(camposFaltando({ ...base, acesso: { opcao: OUTRO, outro: ' ' } })).toEqual(['acesso_outro']);
    expect(camposFaltando({ ...base, acesso: { opcao: OUTRO, outro: 'Barco' } })).toEqual([]);
  });

  it('opcionais (casos, confirmações, rede, fotos...) não bloqueiam o envio', () => {
    const a = { ...acionamentoVazio(), ocorrencia: '1', equipe: 'E1', endereco: 'Rua', acesso: { opcao: 'Área privada', outro: '' } };
    expect(camposFaltando(a)).toEqual([]);
  });
});

describe('linkWhatsApp', () => {
  it('sem número: o WhatsApp pergunta o contato; o texto vai codificado', () => {
    expect(linkWhatsApp('*Oi* & tchau\n➡️', '')).toBe('https://wa.me/?text=*Oi*%20%26%20tchau%0A%E2%9E%A1%EF%B8%8F');
  });

  it('com número: só os dígitos', () => {
    expect(soDigitos('+55 (69) 99999-0000')).toBe('5569999990000');
    expect(linkWhatsApp('x', '+55 (69) 99999-0000')).toBe('https://wa.me/5569999990000?text=x');
  });
});

describe('rascunho gravado', () => {
  it('ida e volta sem perder nada', () => {
    const a = {
      ...acionamentoVazio('5569'),
      casos: ['Condutor', 'Poste'],
      confirmacoes: ['Sim', '', 'N/A', 'Não', ''] as const,
      ocorrencia: '9',
      acesso: { opcao: OUTRO, outro: 'Barco' },
      bitola: { opcao: '4/0 AWG', outro: 'guardado' },
    };
    const copia = { ...a, confirmacoes: [...a.confirmacoes] };
    expect(lerRascunho(gravarRascunho(copia))).toEqual(copia);
  });

  it('ilegível, de outra versão ou vazio: formulário em branco', () => {
    expect(lerRascunho(null)).toEqual(acionamentoVazio());
    expect(lerRascunho('{quebrado')).toEqual(acionamentoVazio());
    expect(lerRascunho('[]')).toEqual(acionamentoVazio());
    expect(lerRascunho(JSON.stringify({ versao: 99, dados: { ocorrencia: '1' } }))).toEqual(acionamentoVazio());
  });

  it('valores impossíveis são descartados campo a campo', () => {
    const json = JSON.stringify({
      versao: 1,
      dados: {
        casos: ['Poste', 'Inventado', 'Poste', 3],
        confirmacoes: ['Talvez', 'Não'],
        ocorrencia: 42,
        equipe: 'E1',
        acesso: { opcao: 'Teleporte', outro: 7 },
        bitola: { opcao: OUTRO, outro: '25 mm²' },
        comunicacao: 'Rádio',
      },
    });
    const a = lerRascunho(json);
    expect(a.casos).toEqual(['Poste']);
    expect(a.confirmacoes).toEqual(['', 'Não', '', '', '']);
    expect(a.ocorrencia).toBe('');
    expect(a.equipe).toBe('E1');
    expect(a.acesso).toEqual({ opcao: '', outro: '' });
    expect(a.bitola).toEqual({ opcao: OUTRO, outro: '25 mm²' });
    expect(a.comunicacao).toEqual([]);
    expect(a.fone).toBe('');
  });
});
