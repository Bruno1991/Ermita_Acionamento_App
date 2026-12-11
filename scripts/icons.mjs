// Gera os ícones do app a partir de assets-src/icon.svg (quadrado azul com o raio). Rode com `pnpm icons` após
// mudar o desenho: favicon e ícones da página (public/) e os mipmaps do APK (android/app/src/main/res/).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const svg = readFileSync(fileURLToPath(new URL('../assets-src/icon.svg', import.meta.url)), 'utf8');
const pub = fileURLToPath(new URL('../public/', import.meta.url));
const res = fileURLToPath(new URL('../android/app/src/main/res/', import.meta.url));
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

/** Ícone completo (fundo azul + raio) em `size` px. */
const completo = (size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

/** Só o raio (camada da frente do ícone adaptativo; o azul vem de @color/ic_launcher_background), a `scale` do lado. */
async function soRaio(size, scale) {
  const raio = svg.replace(/<rect[^>]*\/>/, '');
  const inner = Math.round(size * scale);
  const pad = Math.floor((size - inner) / 2);
  return sharp(Buffer.from(raio), { density: 300 })
    .resize(inner, inner, { fit: 'contain', background: transparent })
    .extend({ top: pad, bottom: size - inner - pad, left: pad, right: size - inner - pad, background: transparent })
    .png()
    .toBuffer();
}

mkdirSync(pub, { recursive: true });
writeFileSync(`${pub}icon.png`, await completo(512));
writeFileSync(`${pub}favicon.png`, await completo(64));
writeFileSync(`${pub}apple-touch-icon.png`, await completo(180));

// Ícone clássico (48dp) e camada da frente do ícone adaptativo (108dp).
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, k] of Object.entries(DENSITIES)) {
  const dir = `${res}mipmap-${name}/`;
  mkdirSync(dir, { recursive: true });
  const legacy = await completo(Math.round(48 * k));
  writeFileSync(`${dir}ic_launcher.png`, legacy);
  writeFileSync(`${dir}ic_launcher_round.png`, legacy);
  // 0.65: o raio inteiro (diagonal ~477 de 512) cabe no círculo seguro de 66dp (a tela de abertura do Android 12+
  // recorta em círculo).
  writeFileSync(`${dir}ic_launcher_foreground.png`, await soRaio(Math.round(108 * k), 0.65));
}

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
mkdirSync(`${res}mipmap-anydpi-v26/`, { recursive: true });
writeFileSync(`${res}mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
writeFileSync(`${res}mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);
console.log('Ícones gerados em public/ e android/app/src/main/res/mipmap-*');
