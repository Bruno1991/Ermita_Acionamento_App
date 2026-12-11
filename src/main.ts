import './fonts.css';
import './styles.css';
import { startApp } from './app';
import { lerEspelho } from './espelho';
import { initTheme } from './theme';
import { byId } from './ui/dom';
import { initUpdates } from './update';

initTheme(byId('theme-toggle'), byId('estilo-toggle'));
// O espelho no IndexedDB (espelho.ts) cobre o localStorage apagado pelo Android: lido antes de montar a tela.
void lerEspelho().then((espelho) => startApp(byId('app'), byId('acoes'), window.localStorage, espelho));
initUpdates();
// Pede ao navegador para não apagar o rascunho e as fotos quando faltar espaço no celular.
void navigator.storage?.persist?.().catch(() => undefined);
