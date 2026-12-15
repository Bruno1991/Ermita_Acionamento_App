import type { TurnoCompartilhado } from 'kit-campo/turno';
import type { Acionamento } from './formulario';

/** O que veio da Folha: o formulário com os vazios preenchidos e o que foi usado (para o aviso). */
export interface DaFolha {
  a: Acionamento;
  usados: string[];
}

/**
 * Preenche, só onde está vazio, a equipe do turno, o número da ocorrência mais recente da Folha (a que está sendo
 * preenchida, se for ocorrência) e, no endereço, a UTM dela. O que o eletricista já digitou fica. Sem DOM.
 */
export function usarFolha(atual: Acionamento, turno: TurnoCompartilhado): DaFolha {
  const a = structuredClone(atual);
  const usados: string[] = [];
  if (!a.equipe.trim() && turno.equipe) {
    a.equipe = turno.equipe;
    usados.push('equipe');
  }
  const oc = turno.oss.find((o) => o.tipo === 'OCORRENCIA' && o.numero);
  if (oc && !a.ocorrencia.trim()) {
    a.ocorrencia = oc.numero;
    usados.push(`ocorrência ${oc.numero}`);
  }
  if (oc?.utm && !a.endereco.trim()) {
    a.endereco = `UTM ${oc.utm}`;
    usados.push('UTM');
  }
  return { a, usados };
}

/** A Folha tem algo que o Acionamento usa (decide se o botão aparece). */
export function folhaServe(turno: TurnoCompartilhado | null): turno is TurnoCompartilhado {
  return !!turno && (!!turno.equipe || turno.oss.some((o) => o.tipo === 'OCORRENCIA' && !!o.numero));
}
