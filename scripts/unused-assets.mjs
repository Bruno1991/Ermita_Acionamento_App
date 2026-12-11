// Arquivos do build que o app nunca carrega: as dependências opcionais do jsPDF (doc.html() e SVG). O APK
// (scripts/apk.mjs) não leva esses arquivos. Os padrões do jsPDF são os do Ferracine Prod; os de fontes de outros
// alfabetos ficam de fora porque aqui o build só gera fontes latinas.

/** Testa o nome de um arquivo do build (cópias fora do Vite). */
export function isUnusedAsset(path) {
  const name = path.replace(/\\/g, '/').split('/').pop() ?? '';
  return /^(html2canvas|purify\.es|index\.es)-.*\.js$/.test(name);
}
