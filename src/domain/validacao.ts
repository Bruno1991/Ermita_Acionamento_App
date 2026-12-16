import { OUTRO, type Acionamento } from './formulario';

/** Campos obrigatórios (*), com o id do elemento que fica marcado na tela. */
type CampoObrigatorio = 'ocorrencia' | 'equipe' | 'endereco' | 'acesso' | 'acesso_outro';

/**
 * Obrigatórios que faltam, na ordem da tela (o primeiro é para onde a tela rola): Número da Ocorrência, Equipe,
 * Endereço e Condição de ACESSO (uma ou mais). Com "Outro" marcado no acesso e sem texto, falta o campo "Outro".
 */
export function camposFaltando(a: Acionamento): CampoObrigatorio[] {
  const faltam: CampoObrigatorio[] = [];
  if (!a.ocorrencia.trim()) faltam.push('ocorrencia');
  if (!a.equipe.trim()) faltam.push('equipe');
  if (!a.endereco.trim()) faltam.push('endereco');
  if (!a.acesso.marcados.length) faltam.push('acesso');
  else if (a.acesso.marcados.includes(OUTRO) && !a.acesso.outro.trim()) faltam.push('acesso_outro');
  return faltam;
}
