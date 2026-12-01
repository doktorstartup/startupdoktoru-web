// Söz hikâyesini Instagram kuyruğuna alır: görseli Storage'a yükler, ilk boş sabah 07:00'a (TR) yerleştirir.
// Yayını site yapar (/api/cron/hikaye, 15 dk'da bir; Paylaşım düğmesi kapalıysa atmaz).
//
// Kullanım: node scripts/hikaye/kuyruga-al.mjs <gorsel.jpg> "<söz>"
// Hafta:    node scripts/hikaye/kuyruga-al.mjs --klasor ~/Desktop/hikaye-ornekleri/<hafta>   (uret.mjs çıktısı)
//           Klasörde ust-duzen.mjs çıktısı (ust/NN-ad.jpg, yazı üstte düzen) varsa çizimli sürüm olarak o kullanılır.
// Liste:    node scripts/hikaye/kuyruga-al.mjs --liste
// İptal:    node scripts/hikaye/kuyruga-al.mjs --iptal <id>
//
// Instagram dönüşümü (2026-12-01): Instagram'da günler "koyu zemin düz yazı" (duz.mjs) ile çizimli sürüm arasında
// sırayla değişir; her söz Instagram'a tek sürümüyle bir kez çıkar. LinkedIn ve TikTok her gün çizimli sürümü alır.
import { readFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "../../node_modules/@supabase/supabase-js/dist/index.mjs";
import { duzGorseller } from "./duz.mjs";

const KOK = dirname(fileURLToPath(import.meta.url));
const SAAT = 7; // TR
const LINKEDIN_FARK_DK = 90; // LinkedIn gönderisi 08:30 TR (sozler.json'da "linkedin" metni varsa)
const env = Object.fromEntries(
  readFileSync(join(KOK, "../../.env.local"), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const tr = (t) => new Date(t).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium", timeStyle: "short" });
const hata = (e) => { if (e) { console.error(e.message); process.exit(1); } };

const [a, b] = process.argv.slice(2);
if (a === "--liste") {
  const { data, error } = await db.from("ds_hikaye_kuyruk").select("id, soz, yayin_at, durum, hata, ig_gorsel_yol").gte("yayin_at", new Date(Date.now() - 3 * 86400000).toISOString()).order("yayin_at");
  hata(error);
  for (const s of data) console.log(`${tr(s.yayin_at)}  ${s.durum.padEnd(9)} IG:${s.ig_gorsel_yol ? "düz    " : "çizimli"} ${s.id}  ${s.soz.slice(0, 60)}${s.hata ? `  (${s.hata})` : ""}`);
  process.exit(0);
}
if (a === "--iptal") {
  const { data, error } = await db.from("ds_hikaye_kuyruk").update({ durum: "iptal" }).eq("id", b).eq("durum", "bekliyor").select("id");
  hata(error);
  console.log(data.length ? "İptal edildi." : "Bulunamadı ya da yayın başladı.");
  process.exit(0);
}
// --klasor: uret.mjs çıktısı; klasördeki NN-ad.jpg'ler sırayla, sözleri sozler.json'dan (silinen görsel atlanır).
const isler =
  a === "--klasor"
    ? JSON.parse(readFileSync(join(b, "sozler.json"), "utf8"))
        .map((s, i) => {
          const ad = `${String(i + 1).padStart(2, "0")}-${s.ad}.jpg`;
          return [existsSync(join(b, "ust", ad)) ? join(b, "ust", ad) : join(b, ad), s.soz, s.linkedin];
        })
        .filter(([d]) => existsSync(d))
    : [[a, b]];
if (!a || !b) {
  console.error('Kullanım: node scripts/hikaye/kuyruga-al.mjs <gorsel.jpg> "<söz>"  |  --klasor <klasör>');
  process.exit(1);
}

for (const [dosya, soz, linkedin] of isler) {
  // İlk boş gün: yarın ya da sonrası (bugünün 07:00'ı geçmiş olabilir), dolu günler atlanır.
  const { data: dolu, error } = await db.from("ds_hikaye_kuyruk").select("yayin_at").in("durum", ["bekliyor", "isleniyor", "yayinda"]).gte("yayin_at", new Date().toISOString());
  hata(error);
  const gunler = new Set(dolu.map((d) => new Date(d.yayin_at).toLocaleDateString("sv", { timeZone: "Europe/Istanbul" })));
  const an = new Date();
  let yayin;
  for (let i = 0; i < 60; i++) {
    const gun = new Date(an.getTime() + i * 86400000).toLocaleDateString("sv", { timeZone: "Europe/Istanbul" });
    const t = new Date(`${gun}T${String(SAAT).padStart(2, "0")}:00:00+03:00`);
    if (t.getTime() > an.getTime() + 30 * 60000 && !gunler.has(gun)) { yayin = t; break; }
  }

  // Bir önceki günün Instagram sürümü çizimliyse bu gün koyu düz yazı, düzse çizimli.
  const { data: onceki, error: e1 } = await db.from("ds_hikaye_kuyruk").select("ig_gorsel_yol").in("durum", ["bekliyor", "isleniyor", "yayinda"]).lt("yayin_at", yayin.toISOString()).order("yayin_at", { ascending: false }).limit(1);
  hata(e1);
  const duz = !!onceki?.length && !onceki[0].ig_gorsel_yol;
  const yukle = async (veri) => {
    const y = `hikaye/${randomUUID()}.jpg`;
    hata((await db.storage.from("paylasim-video").upload(y, veri, { contentType: "image/jpeg" })).error);
    return y;
  };
  const yol = await yukle(readFileSync(dosya));
  const igYol = duz ? await yukle((await duzGorseller([soz]))[0]) : null;
  const { data: satir, error: e2 } = await db.from("ds_hikaye_kuyruk").insert({ soz, gorsel_yol: yol, ig_gorsel_yol: igYol, yayin_at: yayin.toISOString(), ...(linkedin ? { linkedin_metin: linkedin, linkedin_at: new Date(yayin.getTime() + LINKEDIN_FARK_DK * 60000).toISOString() } : {}) }).select("id").single();
  hata(e2);
  console.log(`✓ ${tr(yayin)} Instagram: ${duz ? "koyu düz yazı" : "çizimli"}${linkedin ? " +LinkedIn" : ""} — ${soz.slice(0, 60)} (${satir.id})`);
}
