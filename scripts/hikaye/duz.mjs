// Söz hikâyesinin Instagram'a özel "koyu zemin düz yazı" sürümü (2026-12-01 deneyi).
// 90 günlük Business Suite taraması: elle atılan, Instagram'ın kendi yazı modunda koyu zeminli düz yazı hikâyeler
// ortanca ~900 görüntülendi; çizimli sürüm ~170. Instagram'da günler bu sürümle çizimli sürüm arasında dönüşümlüdür
// (kuyruga-al.mjs), LinkedIn ve TikTok hep çizimli sürümü alır. Aynı söz Instagram'a bir kez çıkar.
//
// Tek başına: node scripts/hikaye/duz.mjs "<söz>" <çıktı.jpg>
import { chromium } from "../haber/node_modules/playwright-core/index.mjs";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");

const html = (soz) => {
  const boy = soz.length > 90 ? 62 : soz.length > 60 ? 70 : 78;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { width: 1080px; height: 1920px; overflow: hidden; background: #141416; display: flex; align-items: center; justify-content: center; }
  .soz { width: 860px; margin-top: -120px; text-align: center; color: #fff; font-family: "Helvetica Neue", "Avenir Next", sans-serif;
         font-size: ${boy}px; line-height: 1.32; font-weight: 500; text-wrap: balance; }
  </style></head><body><div class="soz">${esc(soz)}</div></body></html>`;
};

// Söz listesi için JPEG tamponları (tek tarayıcı).
export async function duzGorseller(sozler) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    const sonuc = [];
    for (const soz of sozler) {
      await page.setContent(html(soz), { waitUntil: "load" });
      sonuc.push(await page.screenshot({ type: "jpeg", quality: 92 }));
    }
    return sonuc;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [soz, cikti] = process.argv.slice(2);
  if (!soz || !cikti) { console.error('Kullanım: node scripts/hikaye/duz.mjs "<söz>" <çıktı.jpg>'); process.exit(1); }
  writeFileSync(cikti, (await duzGorseller([soz]))[0]);
  console.log(cikti);
}
