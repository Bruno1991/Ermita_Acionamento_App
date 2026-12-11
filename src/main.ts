import './fonts.css';
import './styles.css';
import { initTheme } from './theme';
import { byId } from './ui/dom';
import { iniciarTela } from './ui/tela';
import { initUpdates } from './update';

initTheme(byId('theme-toggle'), byId('estilo-toggle'));
iniciarTela(byId('app'), byId('acoes'));
initUpdates();
// Pede ao navegador para não apagar o rascunho e as fotos quando faltar espaço no celular.
void navigator.storage?.persist?.().catch(() => undefined);
