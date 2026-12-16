import { numeroOuSN } from 'kit-campo/texto';
import { startRegistros } from 'kit-campo/app-registros';
import { sobDemanda } from 'kit-campo/carregar';
import { byId } from 'kit-campo/dom';
import { lerEspelho } from 'kit-campo/espelho';
import { iniciar } from 'kit-campo/iniciar';
import { acionamentoScreen } from './acionamento-screen';
import { registroLabel } from './domain/format';
import { FORMULARIO, registros, STORAGE_KEY } from './storage';
import './acionamento.css'; // por último: usa as camadas (@layer) de comum/styles.css

const pdf = sobDemanda(() => import('./pdf'));

iniciar(async () =>
  startRegistros({
    root: byId('app'),
    store: window.localStorage,
    espelho: await lerEspelho(STORAGE_KEY),
    registros,
    formulario: FORMULARIO,
    textos: {
      nome: 'acionamento',
      botaoFinalizar: 'Finalizar acionamento',
      titulo: 'Últimos acionamentos',
      identificacao: (a) => `Ocorrência ${numeroOuSN(a.ocorrencia)}`,
      rotulo: registroLabel,
    },
    tela: acionamentoScreen,
    carregarPdf: pdf.carregar,
  }),
);
