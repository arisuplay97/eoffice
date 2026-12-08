import { getWitaClockParts } from "@/lib/phone";
import { isBlockedKey, setBlockKey } from "@/lib/rate-limit";
import { callSharedAi, fixUnbalancedWhatsAppBold, getAiConfig } from "@/lib/ai";
import { extractAduanIdFromText } from "@/lib/aduan-rules";
import { isBuatAduanCommand, isCekTagihanCommand } from "@/lib/wa-keywords";
import type { ReplyButton } from "@/lib/kirimin";

/**
 * TIARA Asisten Virtual untuk pelanggan (06_AsistenVirtual_Direksi_AI.gs).
 * Hanya untuk teks bebas di menu awal. Maksud yang dikenali dijawab dengan teks baku tanpa AI;
 * AI hanya dipanggil untuk sisanya, jawabannya dipagari, dan bila AI mati/gagal bot kembali ke menu biasa.
 */


function inferCabangByWilayah(wilayah: string): string {
  const w = String(wilayah || "").toLowerCase();
  const names = [
    "praya barat daya", "praya barat", "praya timur", "praya tengah", "praya", "pujut", "jonggat",
    "kopang", "janapria", "batukliang utara", "batukliang", "pringgarata",
  ];
  const hit = names.find((n) => w.includes(n));
  return hit ? "Cabang " + hit.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : "";
}

export function normalizeVirtualAssistantReply(text: string) {
  text = String(text || '').trim();
  if (!text) return '';
  text = text
    .replace(/\r/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*([^*\n][\s\S]*?[^*\n])\*\*/g, '*$1*')
    .replace(/_([^_\n][\s\S]*?[^_\n])__/g, '*$1*')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  text = sanitizeCustomerVirtualAssistantOrganization(text);
  return fixUnbalancedWhatsAppBold(text);
}

export function sanitizeCustomerVirtualAssistantOrganization(text: string) {
  text = String(text || '');
  if (!text) return '';

  // Pengaman keras agar provider AI tidak mengambil contoh/brand PDAM lain.
  // Identitas resmi pelanggan SIAGA TIARA hanya PERUMDA Tirta Ardhia Rinjani.
  return text
    .replace(/SIAGA\s+PDAM\s+Giri\s+Menang/gi, 'SIAGA TIARA')
    .replace(/PDAM\s+Giri\s+Menang/gi, 'PERUMDA Tirta Ardhia Rinjani')
    .replace(/Perumda\s+Giri\s+Menang/gi, 'PERUMDA Tirta Ardhia Rinjani')
    .replace(/Tirta\s+Giri\s+Menang/gi, 'Tirta Ardhia Rinjani')
    .replace(/Kabupaten\s+Lombok\s+Barat/gi, 'Kabupaten Lombok Tengah');
}


// ============================================================
// V10.9.226 - AI pelanggan dikunci identitas PERUMDA TAR + status aduan gaya resmi
// Catatan: jawaban tetap Bahasa Indonesia resmi. Sasak/typo hanya dipakai
// untuk menangkap maksud pelanggan, bukan untuk membuka topik umum lain.
// V10.9.225: tambah normalisasi typo umum pelanggan agar kalimat seperti
// "kpn nyla air", "aiir blm idup", "tagihn naek", "piran nyale aim" tetap terbaca.
// ============================================================
export function normalizeCustomerTypoText(text: string) {
  let raw = String(text || '').toLowerCase();
  if (!raw) return '';

  let t = ' ' + raw
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1')
    .replace(/\s+/g, ' ')
    .trim() + ' ';

  let typoRules: Array<[RegExp, string]> = [
    // kata tanya / keluhan umum
    [/\b(kpn|kapn|kapaan|kapang|piran|pirean|piraan|sekat|seket|seked)\b/g, ' kapan '],
    [/\b(knp|kenpa|kenp|napa|ngape|ngapa|kembe|kembeq|kembek|ngumbe|ngumbeq)\b/g, ' kenapa kapan '],
    [/\b(blm|blom|belom|belun|blum|belm|bloman)\b/g, ' belum '],
    [/\b(gk|ga|gak|ngak|nggak|ngga|ndak|ndaq|ndeq|ndek|endek|endeq|nda|dek|tak)\b/g, ' tidak '],
    [/\b(udah|sdh|suda)\b/g, ' sudah '],

    // air / gangguan teknis
    [/\b(aiir|airr|aer|aor|ajr|aie|ayr|aire|aik|aiq|aim|aem|aeq|aieq|aiaq|toto)\b/g, ' air '],
    [/\b(nyla|nylaa|nyalaa|nyalah|nyale|nyaleq|nyalaq|nyalan|nyalane|nyle|nyaleh)\b/g, ' nyala '],
    [/\b(idup|hdup|iduq|hidupne|hdupne)\b/g, ' hidup '],
    [/\b(ngalir|mngalir|menggalir|mengalr|mengalirn|alirn)\b/g, ' mengalir '],
    [/\b(kluar|kelua|kluarr|keluaq|keluarq|metu|embet|embetn)\b/g, ' keluar '],
    [/\b(mat|mti|mate|matiq|matin)\b/g, ' mati '],
    [/\b(pipah|pipaq|pipaah|pipa2)\b/g, ' pipa '],
    [/\b(bocr|bocorr|bocorq|bocorne|rembes|rembesan)\b/g, ' bocor '],
    [/\b(krh|keru|keroh|putek|puteq|butek|butekne)\b/g, ' keruh '],
    [/\b(kcil|kcl|kecill|kodeq|kodek|kedik|kedek|cenik|cerik|kecit)\b/g, ' kecil '],
    [/\b(tekananx|tekananya|debitx|debitnya)\b/g, ' tekanan debit '],
    [/\b(meteran|mter|meternya|standmeter|standn)\b/g, ' meter stand meter '],

    // tagihan / status / informasi
    [/\b(tagihn|tagian|taghan|tagihannya|tagihanya|tagihann|tagiham)\b/g, ' tagihan '],
    [/\b(rekenig|rekeningg|rekning|rek)\b/g, ' rekening '],
    [/\b(naek|naikk|nambah|melonjaknya|bengkak|membengkak|mahl|mahalnya|beleq|belek|beloq)\b/g, ' naik mahal besar '],
    [/\b(stts|setatus|statusnya|progresnya|progressnya|progres|progress)\b/g, ' status progres '],
    [/\b(aduann|aduanya|laporann|laporanya|aduang|aduq)\b/g, ' aduan laporan '],
    [/\b(alamt|alamatnya|lokasix|lokasinya)\b/g, ' alamat lokasi '],
    [/\b(kantorx|kantorne|loketne|loketx)\b/g, ' kantor loket '],
    [/\b(tariff|tarip|tarifnya)\b/g, ' tarif '],
    [/\b(pasangx|pasangin|sambungn|sambungannya|sambunganx|anyar|baruq)\b/g, ' pasang sambungan baru '],

    // angka/durasi umum Sasak/typo
    [/\b(sekeq|saiq|sopoq|sopok)\b/g, ' 1 '],
    [/\b(due)\b/g, ' 2 '],
    [/\b(telu|telo)\b/g, ' 3 '],
    [/\b(jelo|jeloq|jelone)\b/g, ' hari ']
  ];

  for (let i = 0; i < typoRules.length; i++) {
    t = t.replace(typoRules[i][0], typoRules[i][1]);
  }

  // Fuzzy ringan untuk typo 1 huruf pada kata kunci layanan.
  // Aman karena hanya kamus layanan PDAM, bukan semua kata bebas.
  let dictionary = [
    'air','nyala','hidup','mengalir','keluar','mati','bocor','pipa','keruh','kecil','meter',
    'tagihan','rekening','status','aduan','laporan','alamat','kantor','loket','tarif','pasang','sambungan',
    'pelanggan','praya','pujut','kopang','jonggat','janapria','batukliang','pringgarata'
  ];
  let tokens = t.trim().split(/\s+/).map(function(tok) {
    if (!tok || tok.length < 3 || /^\d+$/.test(tok)) return tok;
    for (let d = 0; d < dictionary.length; d++) {
      let target = dictionary[d];
      if (tok === target) return tok;
      if (Math.abs(tok.length - target.length) <= 1 && customerTypoEditDistanceOne(tok, target)) return target;
    }
    return tok;
  });

  return tokens.join(' ').replace(/\s+/g, ' ').trim();
}

export function customerTypoEditDistanceOne(a: string, b: string) {
  a = String(a || '');
  b = String(b || '');
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a.charAt(i) === b.charAt(j)) { i++; j++; continue; }
    edits++;
    if (edits > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

export function normalizeSasakLombokTengahText(text: string) {
  let raw = String(text || '').toLowerCase();
  if (!raw) return '';
  let typoNorm = normalizeCustomerTypoText(raw);

  let t = ' ' + (raw + ' ' + typoNorm)
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() + ' ';

  let rules: Array<[RegExp, string]> = [
    // Air/PDAM
    [/\b(aiq|aik|aim|aem|aeq|aieq|aiaq|aiqnya|aiknya|toto)\b/g, ' air '],
    [/\bledeng\b/g, ' air pdam '],

    // Tidak/ada/keluar/nyala
    [/\b(ndeq|ndek|endek|endeq|nendeq|ndak|ndaq|nda|dek)\b/g, ' tidak '],
    [/\b(ndaraq|ndarak|ndareq|ndarakne|ndaraqne)\b/g, ' tidak ada '],
    [/\b(araq|arak|ara)\b/g, ' ada '],
    [/\b(mate|matiq|matin)\b/g, ' mati '],
    [/\b(idup|iduq|hidupne)\b/g, ' hidup '],
    [/\b(nyale|nyalaq|nyalan|nyalane)\b/g, ' nyala '],
    [/\b(metu|keluaq|keluarq|tebete|tebeteq|embet|embetn)\b/g, ' keluar '],
    [/\b(ngalir|mengalirn|alirn)\b/g, ' mengalir '],

    // Keluhan teknis
    [/\b(bocorq|bocorne|rembes|rembesan|pipaq)\b/g, ' bocor pipa '],
    [/\b(kodeq|kodek|kedik|kedek|cenik|cerik|kecit)\b/g, ' kecil '],
    [/\b(beleq|belek|beloq)\b/g, ' besar mahal naik '],
    [/\b(putek|puteq|butek|butekne|keru)\b/g, ' keruh '],
    [/\b(bauq|baune)\b/g, ' bau '],
    [/\b(macetn|macetne)\b/g, ' macet '],

    // Waktu/lokasi/pertanyaan
    [/\b(piran|pirean|piraan|sekat|seket|seked)\b/g, ' kapan '],
    [/\b(jelo|jeloq|jelone)\b/g, ' hari '],
    [/\b(jamne|jamn)\b/g, ' jam '],
    [/\b(mbe|embe)\b/g, ' dimana '],
    [/\b(leq|lek|eleq)\b/g, ' di '],
    [/\b(kembe|kembeq|kembek|kenape|kenapo|ngumbe|ngumbeq)\b/g, ' kenapa kapan '],
    [/\b(napi|apiq)\b/g, ' apa '],

    // Pelanggan/lapor/tagihan/info
    [/\b(tiang|tiyang|akuq)\b/g, ' saya '],
    [/\b(side|pelungguh|kamuq)\b/g, ' anda '],
    [/\b(adu|ngadu|aduang|aduq)\b/g, ' lapor aduan '],
    [/\b(aji|ajine|biayaq|bayaraq|bayeq)\b/g, ' harga bayar tagihan '],
    [/\b(kantorne|loketne)\b/g, ' kantor loket '],
    [/\b(anyar|baruq)\b/g, ' baru '],

    // Angka yang sering muncul di keluhan durasi
    [/\b(sekeq|saiq|sopoq|sopok)\b/g, ' 1 '],
    [/\b(dua|due)\b/g, ' 2 '],
    [/\b(telu|telo)\b/g, ' 3 '],
    [/\b(pat|empat)\b/g, ' 4 '],
    [/\b(lime|lima)\b/g, ' 5 ']
  ];

  for (let i = 0; i < rules.length; i++) {
    t = t.replace(rules[i][0], rules[i][1]);
  }
  t = t.replace(/\s+/g, ' ').trim();

  // Kembalikan teks asli + bantuan typo/Sasak agar regex tetap aman
  // dan tidak kehilangan kata asli pelanggan.
  return (raw + ' ' + typoNorm + ' ' + t).replace(/\s+/g, ' ').trim();
}

export function isSasakLombokTengahLikelyText(text: string) {
  text = String(text || '').toLowerCase();
  return /\b(aiq|aik|aim|aem|aeq|aieq|aiaq|aer|aor|ayr|airr|toto|ndeq|ndek|endek|endeq|nendeq|ndaraq|ndarak|araq|arak|mate|nyale|nyla|nyalaa|nyalaq|metu|keluaq|kodeq|kodek|beleq|belek|putek|puteq|piran|sekat|seket|seked|jelo|mbe|embe|kembe|kembeq|kembek|leq|lek|ngumbe|napi|tiang|side|pelungguh|aduang|ajine|anyar|kpn|knp|blm|blom|tagihn|naek|stts)\b/i.test(text);
}

export function buildCustomerVirtualAssistantMenuButtons(primary: string, count: number) {
  let buttons: ReplyButton[] = [];
  primary = String(primary || '').toUpperCase();
  count = Number(count || 0) || 0;

  // Tombol AI pelanggan dibuat kontekstual, bukan selalu Menu Utama saja.
  // Maksimal 3 tombol sesuai batas reply button WhatsApp.
  if (primary === 'ADUAN') buttons.push({ id: 'MENU_2_ADUAN_CEPAT', title: 'Buat Aduan' });
  if (primary === 'STATUS') buttons.push({ id: 'MENU_2_STATUS', title: 'Cek Status' });
  if (primary === 'TAGIHAN') buttons.push({ id: 'MENU_4_CEK_TAGIHAN', title: 'Cek Tagihan' });
  if (primary === 'INFO') buttons.push({ id: 'MENU_5_INFO_LAYANAN', title: 'Info Layanan' });

  // Hubungi Admin hanya muncul jika pelanggan sudah 2x tidak jelas/bingung.
  if (count >= 2) buttons.push({ id: 'PAY_ADMIN', title: 'Hubungi Admin' });

  buttons.push({ id: 'NAV_MENU', title: 'Menu Utama' });

  // Hapus duplikat dan batasi maksimal 3 tombol.
  let seen: Record<string, boolean> = {};
  let out: ReplyButton[] = [];
  buttons.forEach(function(btn) {
    let id = String(btn && btn.id || '');
    if (!id || seen[id]) return;
    seen[id] = true;
    out.push(btn);
  });
  return out.slice(0, 3);
}

export function inferCustomerVirtualAssistantPrimary(message: string, hasMedia: boolean) {
  message = String(message || '');
  if (hasMedia) return 'ADUAN';
  if (isCustomerVirtualAssistantAduanHelpText(message)) return 'ADUAN';
  if (isCustomerVirtualAssistantGangguanText(message)) return 'ADUAN';
  if (isCustomerVirtualAssistantStatusText(message)) return 'STATUS';
  if (isCustomerVirtualAssistantTagihanText(message)) return 'TAGIHAN';
  if (isCustomerVirtualAssistantInfoText(message)) return 'INFO';
  return '';
}

export function isCustomerVirtualAssistantIdentityQuestion(text: string) {
  text = normalizeSasakLombokTengahText(text).toLowerCase();
  return text.indexOf('kamu siapa') !== -1 ||
         text.indexOf('anda siapa') !== -1 ||
         text.indexOf('siapa kamu') !== -1 ||
         text.indexOf('siapa ini') !== -1 ||
         text.indexOf('ini siapa') !== -1 ||
         text.indexOf('bot apa') !== -1 ||
         text.indexOf('tiara itu apa') !== -1 ||
         text.indexOf('siaga tiara itu apa') !== -1;
}

export function isCustomerVirtualAssistantGreetingOnly(text: string) {
  text = String(text || '').toLowerCase().replace(/[!?.]/g, '').replace(/\s+/g, ' ').trim();
  return text === 'halo' || text === 'hallo' || text === 'hai' || text === 'hi' ||
         text === 'min' || text === 'admin' || text === 'permisi' ||
         text === 'pagi' || text === 'siang' || text === 'sore' || text === 'malam' ||
         text === 'assalamualaikum' || text === 'assalamu alaikum';
}

export function isCustomerVirtualAssistantAffirmationOnly(text: string) {
  text = String(text || '').toLowerCase().replace(/[!?.]/g, '').replace(/\s+/g, ' ').trim();
  return text === 'sudah benar' || text === 'benar' || text === 'sudah' || text === 'sesuai' ||
         text === 'sudah sesuai' || text === 'iya' || text === 'ya' || text === 'ok' || text === 'oke' ||
         text === 'lanjut' || text === 'bisa' || text === 'betul';
}

export function isCustomerVirtualAssistantThanksOnly(text: string) {
  text = String(text || '').toLowerCase().replace(/[!?.]/g, '').replace(/\s+/g, ' ').trim();
  return text === 'terima kasih' || text === 'terimakasih' || text === 'makasih' || text === 'thanks' || text === 'thank you';
}

export function isCustomerVirtualAssistantGangguanText(text: string) {
  text = normalizeSasakLombokTengahText(text).toLowerCase();
  if (!text) return false;

  // Tangkap bahasa pelanggan yang natural, misalnya:
  // "kenapa udah 3 hari belom nyala praya ini", "air belum hidup", "air tidak keluar".
  let gangguanPattern = /air\s*(mati|tidak\s*ada|tidak\s*mengalir|tidak\s*hidup|tidak\s*keluar|belum\s*mengalir|belom\s*mengalir|belum\s*nyala|belom\s*nyala|belum\s*hidup|belom\s*hidup|nggak\s*mengalir|gak\s*mengalir|ga\s*mengalir|nggak\s*keluar|gak\s*keluar|ga\s*keluar|kecil|keruh|bau|kuning|hitam|macet)|mati\s*air|airnya\s*(mati|belum|belom|nggak|gak|ga|tidak)|tidak\s*ada\s*air|air\s*tidak\s*ada|pipa|bocor|tekanan|meter\s*(rusak|bermasalah)|gangguan|ledeng|kran/i;
  if (gangguanPattern.test(text)) return true;

  let serviceComplaintPattern = /\b(belum|belom|nggak|gak|ga|tidak|tak)\b\s*(nyala|hidup|mengalir|keluar|normal)|(?:udah|sudah)\s*\d+\s*(hari|jam|minggu)\s*(belum|belom|nggak|gak|ga|tidak|tak)|\b(nyala|hidup|mengalir|keluar)\b\s*(belum|belom|nggak|gak|ga|tidak|tak)|\bmati\b\s*(total|semua|lagi)?|\bkapan\s*air\s*(nyala|hidup|mengalir|keluar|normal)|\bkapan\s*(nyala|hidup|mengalir|keluar|normal)\s*air|\b(nyala|hidup|mengalir|keluar|normal)\s*air\s*kapan|\bair\s*(nyala|hidup|mengalir|keluar|normal)?\s*kapan/i;
  if (serviceComplaintPattern.test(text)) return true;

  // V10.9.224: pola bebas Indonesia/Sasak Lombok Tengah.
  // Contoh: "kembe sekat nyale aik", "piran nyale aim",
  // "kapan nyala air di batuson ini".
  let hasAirWord = /\b(air|aik|aiq|aim|aem|aeq|aer|aor|ayr|airr|ledeng|pdam)\b/i.test(text);
  let hasGangguanSignal = /\b(kapan|kenapa|nyala|hidup|mengalir|keluar|mati|belum|belom|tidak|nggak|gak|ga|blm|blom|kpn|knp|ndeq|ndek|kecil|keruh|bocor|tekanan|gangguan|sekat|seket|seked)\b/i.test(text);
  if (hasAirWord && hasGangguanSignal) return true;

  // Jika ada nama cabang/wilayah + keluhan umum, perlakukan sebagai gangguan air, bukan di luar konteks.
  let hasCabang = /(praya|pujut|jonggat|kopang|janapria|batukliang|pringgarata)/i.test(text);
  let hasComplaintTone = /(kenapa|kok|lama|hari|jam|nyala|hidup|mati|keluar|mengalir|kecil|keruh|bocor)/i.test(text);
  if (hasCabang && hasComplaintTone) return true;

  return false;
}

export function isCustomerVirtualAssistantTagihanText(text: string) {
  text = normalizeSasakLombokTengahText(text);
  if (/tagihan|rekening|bayar|pembayaran|nominal|tunggakan|stand\s*meter|angka\s*meter|harga/i.test(text)) return true;
  if (/(tagihan|rekening|harga|air|meter).*(mahal|naik|melonjak|besar)/i.test(text)) return true;
  if (/(mahal|naik|melonjak|besar).*(tagihan|rekening|harga|air|meter)/i.test(text)) return true;
  return false;
}

export function isCustomerVirtualAssistantStatusText(text: string) {
  text = normalizeSasakLombokTengahText(text);
  return /status|progres|progress|cek\s*aduan|cek\s*laporan|aduan\s*saya|laporan\s*saya|lapor\s*aduan\s*saya|tiket|id\s*aduan|sudah\s*ditangani|sudah\s*dikerjakan|belum\s*(ditangani|dikerjakan|direspon|diproses|selesai)|belom\s*(ditangani|dikerjakan|direspon|diproses|selesai)|aduan.*(belum|belom|tidak|gak|ga|nggak).*(dikerjakan|ditangani|direspon|diproses|selesai)|laporan.*(belum|belom|tidak|gak|ga|nggak).*(dikerjakan|ditangani|direspon|diproses|selesai)|mana\s*(kejelasan|progres|status|tindak\s*lanjut)|sampai\s*sekarang.*(aduan|laporan|dikerjakan|ditangani)|foto\s*(respon|selesai|bukti)/i.test(text);
}

export function isCustomerVirtualAssistantInfoText(text: string) {
  text = normalizeSasakLombokTengahText(text);
  return /jadwal|jam\s*(buka|operasional|kerja)|alamat|kantor|loket|layanan|tarif|sambungan\s*baru|pasang\s*baru|pemasangan|balik\s*nama|pindah\s*meter|air\s*tangki|sambung\s*kembali|cara\s*bayar|dimana\s*(kantor|loket)|(kantor|loket).*dimana/i.test(text);
}

export function isCustomerVirtualAssistantFeatureQuestion(text: string) {
  text = normalizeSasakLombokTengahText(text).toLowerCase();
  if (!text) return false;

  // Pertanyaan umum seperti “fiturnya apa saja?” atau “bantu saya”
  // jangan dibalas opening menu polos. AI tetap menjawab dulu, lalu tampilkan menu interaktif.
  return /\b(fitur|fiturnya|menu|layanan|bantuan|bantu\s*saya|bantu|tolong\s*saya|tolong|bisa\s*bantu|mau\s*tanya|ingin\s*tanya|nanya|tanya|butuh\s*bantuan|apa\s*saja|apa\s*aja|bisa\s*apa|cara\s*pakai|cara\s*gunakan|panduan|arahin|arahkan|bingung|gimana\s*ini|bagaimana\s*ini)\b/i.test(text) &&
         !isCustomerVirtualAssistantGangguanText(text) &&
         !isCustomerVirtualAssistantTagihanText(text) &&
         !isCustomerVirtualAssistantStatusText(text);
}


// V10.9.232:
// Pesan lanjutan seperti "saya tidak paham cara mengisinya" harus dipahami
// sebagai kebutuhan bantuan penggunaan menu, bukan dianggap di luar konteks.
export function isCustomerVirtualAssistantAduanHelpText(text: string) {
  text = normalizeSasakLombokTengahText(text).toLowerCase();
  if (!text) return false;

  let asksHow = /\b(cara|gimana|bagaimana|bantu|tolong|bingung|tidak\s*paham|nggak\s*paham|gak\s*paham|ga\s*paham|kurang\s*paham|belum\s*paham|belom\s*paham|ndak\s*paham|ndeq\s*paham|ajari|contoh|format|isi|mengisi|ngisi|isikan|pengisian|data|datanya|isian|apa\s*saja|apa\s*aja|butuh|perlu|syarat|lengkapi|melengkapi)\b/i.test(text);
  let aboutAduan = /\b(aduan|pengaduan|laporan|lapor|keluhan|gangguan|air|pdam|tiara|siaga|menu|tombol|form|datanya|mengisinya|isinya)\b/i.test(text);

  // Jika pelanggan baru saja diberi tahap Buat Aduan, kalimat "cara mengisinya" biasanya
  // merujuk ke format pengaduan. Jangan jawab tidak paham.
  if (asksHow && aboutAduan) return true;
  if (/\b(saya|aku|tiang)\b.*\b(tidak|nggak|gak|ga|belum|belom)\b.*\b(paham|mengerti)\b.*\b(cara|isi|mengisi|ngisi|datanya|form)\b/i.test(text)) return true;
  return false;
}

export function isCustomerVirtualAssistantClearlyOutsideContext(text: string) {
  let originalTextForOutside = String(text || '').toLowerCase();
  text = normalizeSasakLombokTengahText(text).toLowerCase();
  if (!text) return false;
  if (isCustomerVirtualAssistantIdentityQuestion(text) || isCustomerVirtualAssistantGreetingOnly(text) || isCustomerVirtualAssistantThanksOnly(text)) return false;
  if (isCustomerVirtualAssistantAduanHelpText(text) || isCustomerVirtualAssistantFeatureQuestion(text) || isCustomerVirtualAssistantGangguanText(text) || isCustomerVirtualAssistantTagihanText(text) || isCustomerVirtualAssistantStatusText(text) || isCustomerVirtualAssistantInfoText(text)) return false;

  // Di luar konteks = benar-benar bukan layanan air/PDAM/SIAGA TIARA,
  // misalnya matematika, coding, resep, game, politik, hiburan, dll.
  let outsideWords = [
    'resep', 'masak', 'game', 'film', 'lagu', 'musik', 'cuaca', 'berita', 'politik', 'bola',
    'coding', 'kode', 'script', 'program', 'javascript', 'python', 'api', 'model ai', 'gpt',
    'matematika', 'hitung', 'rumus', 'soal', 'pacar', 'jodoh', 'utang', 'pinjaman', 'promo',
    'jualan', 'bitcoin', 'crypto', 'saham', 'anime', 'drama korea'
  ];
  for (let i = 0; i < outsideWords.length; i++) {
    if (originalTextForOutside.indexOf(outsideWords[i]) !== -1 || text.indexOf(outsideWords[i]) !== -1) return true;
  }

  // Pesan sangat random seperti "asdf" tetap tidak dipahami, tetapi jangan memblokir
  // keluhan natural yang memuat wilayah, hari/jam, nyala/hidup/mengalir, dll.
  if (text.length <= 18 && !/(air|pdam|perumda|tiara|siaga|cabang|pelanggan|rekening|meter|tagihan|aduan|laporan|layanan|praya|pujut|kopang|jonggat|janapria|batukliang|pringgarata|nyala|hidup|mati)/i.test(text)) return true;
  return false;
}

export function buildCustomerVirtualAssistantUnknownReply(count: number) {
  let lines = [
    'Saya bantu arahkan ke layanan yang sesuai.',
    'Silakan pilih menu SIAGA TIARA di bawah ini, atau tuliskan kebutuhan layanan air seperti *air mati*, *cek status aduan*, *cek tagihan*, atau *info layanan*. 🙏🏻'
  ];
  if (Number(count || 1) >= 2) lines.push('', 'Jika masih bingung, tersedia pilihan *Hubungi Admin*.');
  return lines.join('\n');
}


export function getCustomerVirtualAssistantIssueLabel(message: string) {
  let text = normalizeSasakLombokTengahText(message).toLowerCase();
  if (/bocor|pipa|pecah|rembes/i.test(text)) return 'kebocoran pipa/air';
  if (/keruh|bau|kuning|hitam|kotor|berpasir|berlumpur/i.test(text)) return 'kualitas air';
  if (/kecil|tekanan|debit|pelan|lemah/i.test(text)) return 'debit/tekanan air kecil';
  if (/meter\s*(rusak|bermasalah|mati|macet)|stand\s*meter/i.test(text)) return 'meter air';
  if (/mati|nyala|hidup|mengalir|keluar|normal|macet/i.test(text)) return 'air tidak mengalir/belum normal';
  return 'gangguan layanan air';
}

export function buildCustomerVirtualAssistantOpening() {
  return [
    'Halo, Bapak/Ibu! 🙂',
    'Saya *TIARA*, Asisten Virtual *PERUMDA Tirta Ardhia Rinjani*. Siap membantu!'
  ].join('\n');
}


// V10.9.223:
// Perkenalan TIARA hanya tampil sekali per nomor per hari.
export function stripCustomerVirtualAssistantOpening(text: string) {
  text = String(text || '').trim();
  if (!text) return '';

  // Hapus variasi pembuka resmi yang biasa muncul di jawaban AI pelanggan.
  text = sanitizeCustomerVirtualAssistantOrganization(text)
    .replace(/^Halo[,!\s]*(Bapak\/Ibu|Bapak|Ibu|Kakak|Kak)?[.!👋🙂\s]*\n\s*Saya\s+\*?TIARA\*?\s*,?\s*Asisten Virtual\s+\*?PERUMDA Tirta Ardhia Rinjani\*?\.?\s*(Siap membantu!?)?\s*\n*/i, '')
    .replace(/^Halo[,!\s]*(Bapak\/Ibu|Bapak|Ibu|Kakak|Kak)?[.!👋🙂\s]*\n+/i, '')
    .replace(/^Saya\s+\*?TIARA\*?\s*,?\s*Asisten Virtual\s+\*?PERUMDA Tirta Ardhia Rinjani\*?\.?\s*(Siap membantu!?)?\s*\n*/i, '')
    .replace(/^Perkenalkan[,!\s]*saya\s+\*?TIARA\*?[^.\n]*\.?\s*\n*/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text;
}

export function customerVirtualAssistantReplyHasIntro(text: string) {
  text = String(text || '');
  return /Saya\s+\*?TIARA\*?\s*,?\s*Asisten Virtual|Perkenalkan\s+.*TIARA/i.test(text);
}
export function buildCustomerVirtualAssistantGangguanReply(message: string) {
  message = String(message || '');
  let cabangText = '';
  const inferredCabang = inferCabangByWilayah(message);
  if (inferredCabang) cabangText = ' di *' + inferredCabang + '*';
  let issueLabel = getCustomerVirtualAssistantIssueLabel(message);

  return [
    buildCustomerVirtualAssistantOpening(),
    '',
    'Kami memahami keluhan Bapak/Ibu terkait *' + issueLabel + '*' + cabangText + '. Mohon maaf atas ketidaknyamanannya. 🙏🏻',
    '',
    'Agar laporan dapat segera diproses, silakan pilih tombol *Buat Aduan* lalu lengkapi data berikut:',
    '1. *Nama pelanggan*',
    '2. *Nomor ID Pelanggan*',
    '3. *Alamat lengkap/lokasi patokan*',
    '4. *Keterangan gangguan* (misal: air mati, kecil, keruh, bocor, meter bermasalah, dll.)',
    '5. *Sejak kapan gangguan terjadi*',
    '',
    'Setelah aduan masuk, petugas cabang akan menindaklanjuti laporan Bapak/Ibu.'
  ].join('\n');
}


export function buildCustomerVirtualAssistantAduanHelpReply(message: string) {
  return [
    buildCustomerVirtualAssistantOpening(),
    '',
    'Bisa, saya bantu. Untuk membuat pengaduan, pilih tombol *Buat Aduan* lalu isi data dengan sederhana dan jelas.',
    '',
    'Contoh format yang bisa ditulis:',
    '*Nama:* Ari',
    '*No Pelanggan:* 12345677',
    '*Keluhan:* air mati sudah 3 hari',
    '*Lokasi/Patokan:* pinggir jalan dekat kantor desa',
    '*Cabang/Wilayah:* Cabang Praya',
    '',
    'Setelah data dikirim, sistem akan membuat *ID Aduan* dan meneruskan laporan ke petugas cabang.'
  ].join('\n');
}

export function buildCustomerVirtualAssistantTagihanReply(message: string) {
  return [
    buildCustomerVirtualAssistantOpening(),
    '',
    'Untuk pertanyaan terkait *tagihan/rekening air*, Bapak/Ibu dapat mengecek melalui menu resmi *Cek Tagihan*.',
    '',
    'Silakan pilih tombol *Cek Tagihan*, lalu masukkan *Nomor ID Pelanggan* sesuai lembar tagihan.',
    '',
    'Jika setelah dicek masih ada perbedaan data, Bapak/Ibu dapat melanjutkan laporan melalui menu yang tersedia.'
  ].join('\n');
}

export function buildCustomerVirtualAssistantStatusReply(message: string) {
  return [
    buildCustomerVirtualAssistantOpening(),
    '',
    'Dari pesan Bapak/Ibu, saya memahami bahwa Bapak/Ibu ingin mengetahui *progres/status pengerjaan* yang sedang berjalan.',
    '',
    'Untuk mengecek status pengerjaan, silakan gunakan menu resmi *SIAGA TIARA* berikut. Bapak/Ibu juga bisa langsung mengirim *No Pelanggan / ID Aduan* setelah pesan ini:',
    '',
    '---',
    '',
    '📋 *CEK STATUS PENGADUAN*',
    '',
    'Menu ini dapat digunakan untuk melacak sampai di mana proses pengerjaan atas pengaduan atau permohonan layanan yang telah Bapak/Ibu ajukan sebelumnya.',
    '',
    'Mohon siapkan informasi berikut agar proses pengecekan lebih cepat:',
    '✅ *Nomor Pelanggan / ID Pelanggan*',
    '✅ *Nomor Tiket Pengaduan* (jika ada)',
    '',
    '---',
    '',
    'Silakan pilih tombol *Cek Status Aduan*, atau langsung kirim *No Pelanggan / ID Aduan* setelah pesan ini.',
    '',
    'Apakah ada hal lain yang bisa TIARA bantu?'
  ].join('\n');
}

export function buildCustomerVirtualAssistantInfoReply(message: string) {
  return [
    buildCustomerVirtualAssistantOpening(),
    '',
    'Untuk informasi layanan seperti jam operasional, alamat kantor, tarif, pembayaran, atau sambungan baru, silakan pilih tombol *Info Layanan*.',
    '',
    'Setelah itu pilih topik informasi yang dibutuhkan dari menu SIAGA TIARA.'
  ].join('\n');
}

export function buildCustomerVirtualAssistantFeatureMenuReply(message: string) {
  return [
    'Bisa, saya bantu. Melalui SIAGA TIARA, Bapak/Ibu dapat menggunakan layanan berikut:',
    '',
    '1. *Buat Aduan* - lapor gangguan air seperti air mati, keruh, kecil, pipa bocor, atau meter bermasalah.',
    '2. *Cek Status Aduan* - melihat progres laporan yang sudah dibuat.',
    '3. *Cek Tagihan* - mengecek informasi tagihan air berdasarkan nomor pelanggan.',
    '4. *Info Layanan* - melihat informasi jam layanan, alamat kantor, tarif, dan layanan lainnya.',
    '',
    'Silakan tekan tombol *Pilih Layanan* di bawah ini, atau balas dengan angka *1 / 2 / 3 / 4*.'
  ].join('\n');
}

export function buildCustomerVirtualAssistantDirectReply(message: string, count: number, hasMedia: boolean) {
  message = String(message || '').trim();
  count = Number(count || 1) || 1;
  let lower = message.toLowerCase();

  if (hasMedia) {
    return {
      reply: [
        buildCustomerVirtualAssistantOpening(),
        '',
        'Foto/media sudah diterima.',
        'Jika media tersebut terkait gangguan layanan air, silakan pilih tombol *Buat Aduan* agar laporan tercatat dan dapat ditindaklanjuti.'
      ].join('\n'),
      navButtons: buildCustomerVirtualAssistantMenuButtons('ADUAN', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantAduanHelpText(message)) {
    return {
      reply: buildCustomerVirtualAssistantAduanHelpReply(message),
      navButtons: buildCustomerVirtualAssistantMenuButtons('ADUAN', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantFeatureQuestion(message)) {
    return {
      reply: buildCustomerVirtualAssistantFeatureMenuReply(message),
      navButtons: buildCustomerVirtualAssistantMenuButtons('', count),
      interactiveMenu: true,
      includeAdmin: count >= 2,
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantIdentityQuestion(message)) {
    return {
      reply: [
        'Saya *TIARA*, asisten virtual SIAGA TIARA untuk layanan PERUMDA Tirta Ardhia Rinjani.',
        'Ketik *menu* untuk melihat layanan.'
      ].join('\n'),
      navButtons: buildCustomerVirtualAssistantMenuButtons('', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantGreetingOnly(message)) {
    return {
      reply: 'Halo 🙂\nSilakan pilih layanan SIAGA TIARA berikut.',
      navButtons: buildCustomerVirtualAssistantMenuButtons('', count),
      interactiveMenu: true,
      includeAdmin: false,
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantThanksOnly(message)) {
    return {
      reply: 'Sama-sama 🙂',
      navButtons: buildCustomerVirtualAssistantMenuButtons('', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantAffirmationOnly(message)) {
    return {
      reply: buildCustomerVirtualAssistantUnknownReply(count),
      navButtons: buildCustomerVirtualAssistantMenuButtons('', count),
      interactiveMenu: true,
      includeAdmin: count >= 2,
      adminAfterThird: true
    };
  }

  if (isCustomerVirtualAssistantGangguanText(message)) {
    return {
      reply: buildCustomerVirtualAssistantGangguanReply(message),
      navButtons: buildCustomerVirtualAssistantMenuButtons('ADUAN', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantStatusText(message)) {
    return {
      reply: buildCustomerVirtualAssistantStatusReply(message),
      navButtons: buildCustomerVirtualAssistantMenuButtons('STATUS', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantTagihanText(message)) {
    return {
      reply: buildCustomerVirtualAssistantTagihanReply(message),
      navButtons: buildCustomerVirtualAssistantMenuButtons('TAGIHAN', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantInfoText(message)) {
    return {
      reply: buildCustomerVirtualAssistantInfoReply(message),
      navButtons: buildCustomerVirtualAssistantMenuButtons('INFO', count),
      adminAfterThird: false
    };
  }

  if (isCustomerVirtualAssistantClearlyOutsideContext(message)) {
    return {
      reply: buildCustomerVirtualAssistantUnknownReply(count),
      navButtons: buildCustomerVirtualAssistantMenuButtons('', count),
      interactiveMenu: true,
      includeAdmin: count >= 2,
      adminAfterThird: true
    };
  }

  return null;
}

export function buildCustomerVirtualAssistantSystemPrompt(count: number, mediaNote: string) {
  count = Number(count || 1) || 1;
  let canSuggestAdmin = count >= 2;
  return [
    'Kamu adalah TIARA Asisten Virtual PERUMDA Tirta Ardhia Rinjani untuk pelanggan WhatsApp SIAGA TIARA.',
    'Identitas resmi wajib: PERUMDA Tirta Ardhia Rinjani Kabupaten Lombok Tengah. Dilarang keras menyebut PDAM Giri Menang, Tirta Giri Menang, Lombok Barat, atau nama PDAM lain.',
    'Jawaban harus sopan, jelas, dan tidak bertele-tele. Untuk keluhan gangguan air boleh lebih dari 3 baris agar tahap pengaduan lengkap.',
    'Pahami pesan pelanggan dalam Bahasa Indonesia, typo umum, singkatan chat, dan Bahasa Sasak Lombok Tengah yang umum dipakai pelanggan. Jawaban tetap memakai Bahasa Indonesia resmi.',
    '',
    'Menu resmi yang boleh disebut hanya ini:',
    '1. Buat Aduan - gangguan air, pipa bocor, air mati/belum nyala, air keruh, tekanan kecil, meter bermasalah.',
    '2. Cek Status Aduan - melihat progres laporan/aduan yang sudah dibuat.',
    '3. Cek Tagihan - tagihan, rekening air, pembayaran, nominal.',
    '4. Info Layanan - jam operasional, alamat kantor, tarif, pemasangan/sambungan, balik nama, pindah meter, air tangki.',
    '',
    'Aturan wajib:',
    '- Untuk semua keluhan teknis layanan air seperti air belum nyala/hidup/mengalir/keluar, air mati, pipa bocor, air keruh, air kecil, tekanan lemah, meter bermasalah, atau menyebut wilayah/cabang seperti Praya + keluhan, jawab dengan pola: salam pembuka singkat, perkenalan TIARA singkat, minta maaf/beri penjelasan, lalu arahkan ke tombol/angka *Buat Aduan* dengan tahap data: nama, nomor pelanggan, alamat/lokasi patokan, keterangan gangguan, sejak kapan.',
    '- Jangan langsung menjawab tidak paham untuk pertanyaan/keluhan layanan PDAM yang ditulis natural, misalnya "kenapa udah 3 hari belom nyala praya ini", "kpn nyla air", "aiir blm idup", "air keruh di rumah", "pipa bocor", "tagihn naek", "status aduan saya", atau Bahasa Sasak Lombok Tengah seperti "aiq ndeq araq", "aik mate", "piran aik nyala", "piran nyale aim", "kembe sekat nyale aik", "tagihan belek".',
    '- Jika pelanggan bertanya lanjutan seperti "saya tidak paham cara mengisinya", "gimana cara isi aduan", "bisa bantu isi", "formatnya gimana", atau "bingung mengisi data", pahami sebagai bantuan *Buat Aduan* dan beri contoh format pengisian. Jangan jawab tidak paham.',
    '- Jika pelanggan bertanya umum atau random seperti "fiturnya apa saja", "bantu saya", "saya mau tanya", "tolong", "bingung", "gimana ini", "ada apa saja", atau pertanyaan bebas yang masih mungkin terkait layanan pelanggan, jawab dulu dengan kalimat bantuan yang natural, lalu arahkan ke tombol *Pilih Layanan* atau angka 1/2/3/4.',
    '- Untuk pertanyaan random yang belum jelas, jangan langsung menolak. Beri jawaban pendek: saya bantu arahkan, lalu sebutkan pilihan layanan resmi. Menu interaktif akan dikirim oleh sistem.',
    '- Untuk tagihan arahkan ke *Cek Tagihan*. Untuk status/progres arahkan ke *Cek Status Aduan*. Untuk alamat/jam/tarif/sambungan baru arahkan ke *Info Layanan*.',
    '- Jangan membuat menu baru selain 1-4 di atas.',
    '- Jangan menyuruh pelanggan mengetik "Laporan Gangguan", "Pengaduan Gangguan", atau frasa baru lain. Arahkan ke angka/tombol menu resmi.',
    '- Perkenalan TIARA hanya boleh muncul sekali di awal percakapan/pertanyaan pertama yang relevan. Untuk pertanyaan berikutnya, langsung jawab inti tanpa mengulang "Saya TIARA".',
    '- Jangan memakai sapaan Bapak/Ibu/Kakak secara berlebihan. Lebih baik langsung jawab inti.',
    '- Jangan bertanya banyak hal seperti tetangga ikut mati atau kondisi lain. Cukup arahkan ke menu yang benar.',
    '- Dilarang membahas matematika, coding, API, model AI, politik, hiburan, resep, game, bahasa daerah selain Sasak Lombok Tengah, atau topik di luar layanan PERUMDA/SIAGA TIARA.',
    "- Jika pesan benar-benar di luar konteks layanan air/PDAM/SIAGA TIARA, jangan memakai kalimat 'tidak paham'. Balas ramah dan arahkan: Layanan ini khusus membantu SIAGA TIARA seperti aduan air, tagihan, status aduan, atau info layanan. Silakan pilih menu di bawah ini atau tuliskan kebutuhan layanan air. 🙏🏻",
    '- Emoji maksimal satu, hanya boleh 🙂 atau 🙏🏻.',
    canSuggestAdmin ? '- Karena pelanggan sudah 2 kali tidak sesuai/masih bingung, boleh tambahkan: Jika masih bingung, silakan ketik *Hubungi Admin*.' : '- Jangan menyarankan Hubungi Admin dulu.',
    mediaNote || ''
  ].filter(Boolean).join('\n');
}

export function stripAdminSuggestionBeforeThird(text: string) {
  text = String(text || '');
  let lines = text.split('\n').filter(function(line) {
    let l = String(line || '').toLowerCase();
    return l.indexOf('hubungi admin') === -1 && l.indexOf('chat admin') === -1 && l.indexOf('admin manusia') === -1 && l.indexOf('cs') === -1;
  });
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function buildCustomerVirtualAssistantUserPrompt(message: string, count: number, mediaNote: string) {
  message = String(message || '').trim();
  count = Number(count || 1) || 1;
  return [
    'Pesan pelanggan:',
    message || '[MEDIA_WHATSAPP]',
    ('Bantuan normalisasi typo/Sasak bila ada: ' + normalizeSasakLombokTengahText(message)),
    '',
    'Tugas: klasifikasikan pesan ke menu resmi SIAGA TIARA dan jawab singkat. Jika pesan memakai typo/singkatan chat atau Bahasa Sasak Lombok Tengah, pahami maksudnya lalu jawab tetap dalam Bahasa Indonesia resmi.',
    'Jika ini keluhan teknis layanan air seperti air belum nyala/hidup/mengalir/keluar walaupun typo, air mati, pipa bocor, air keruh, air kecil, tekanan lemah, meter bermasalah, atau menyebut wilayah/cabang + keluhan, jawab dengan salam pembuka, perkenalan TIARA singkat, permintaan maaf/penjelasan, lalu arahkan ke tombol/angka *Buat Aduan* dan sebutkan tahap data aduan.',
    'Jika pesan adalah lanjutan seperti "saya tidak paham cara mengisinya", "gimana cara isi", "bisa bantu", atau "formatnya gimana", jawab sebagai bantuan pengisian *Buat Aduan* dan berikan contoh format.',
    'Jika pesan bertanya umum/random seperti "fiturnya apa saja", "layanan apa saja", "bantu saya", "saya mau tanya", "tolong", "bingung", atau pertanyaan bebas yang belum jelas, jawab ringkas dan arahkan memilih tombol *Pilih Layanan* atau angka 1/2/3/4.',
    'Jika pertanyaan terkait tagihan arahkan ke *Cek Tagihan*. Jika terkait progres laporan arahkan ke *Cek Status Aduan*. Jika terkait alamat/jam/tarif/sambungan baru arahkan ke *Info Layanan*.',
    'Jangan buat menu baru. Jangan minta pelanggan mengetik "Laporan Gangguan".',
    'Untuk pesan layanan PDAM yang dikenali, boleh pakai salam dan perkenalan TIARA singkat hanya jika belum pernah dikenalkan. Untuk pertanyaan lanjutan, langsung jawab inti.',
    "Jika benar-benar tidak berhubungan dengan layanan air/PDAM/SIAGA TIARA, jangan memakai kalimat 'tidak paham'. Jawab ramah: Layanan ini khusus membantu SIAGA TIARA seperti aduan air, tagihan, status aduan, atau info layanan. Silakan pilih menu di bawah ini atau tuliskan kebutuhan layanan air. 🙏🏻",
    count >= 2 ? 'Percobaan ke-2: boleh tambahkan opsi ketik *Hubungi Admin*.' : 'Jangan menyarankan Hubungi Admin pada percobaan ini.',
    mediaNote || ''
  ].filter(Boolean).join('\n');
}

export function enforceCustomerVirtualAssistantScope(reply: string, originalMessage: string, count: number, hasMedia: boolean) {
  reply = String(reply || '').trim();
  if (!reply) return buildCustomerVirtualAssistantSafeReply(originalMessage, count, hasMedia);

  let lower = reply.toLowerCase();
  let forbidden = [
    'claude code', 'claude', 'anthropic', 'coding', 'pemrograman', 'programming',
    'source code', 'api key', 'base url', 'model ai', 'asisten ai untuk',
    'teknologi', 'pdam setempat', 'pdams setempat',
    'giri menang', 'lombok barat', 'pdam lain', 'tirtagiri',
    'laporan gangguan', 'pengaduan gangguan', 'update pembacaan meter',
    'berikut menu layanan', 'mau pilih menu yang mana'
  ];
  let unsafe = forbidden.some(function(word) { return lower.indexOf(word) !== -1; });

  // Jangan biarkan AI membuat daftar menu panjang/hallucination di pelanggan.
  let looksLikeLongMenu = /1\s*[).\-]|1️⃣|2\s*[).\-]|2️⃣/.test(reply) && reply.length > 280;
  let emojiHits = (reply.match(/🙂|🙏🏻|🙏|💧|✅|📋|🔎|🏠|🛠️|🚰/g) || []).length;
  let tooManyEmojis = emojiHits > 2;

  // Jawaban pelanggan harus mengarah ke menu SIAGA TIARA atau layanan PDAM. Jika tidak, pakai pagar aman.
  let hasSiagaContext = /menu|aduan|tagihan|status|layanan|air|pdam|perumda|tirta|cabang|petugas/i.test(reply);
  if (unsafe || looksLikeLongMenu || tooManyEmojis || !hasSiagaContext) return buildCustomerVirtualAssistantSafeReply(originalMessage, count, hasMedia);

  // Untuk keluhan gangguan air, pembuka/perkenalan boleh tampil agar terasa resmi.
  // Untuk konteks selain gangguan, pembuka panjang tetap diringkas agar tidak berulang.
  if (!isCustomerVirtualAssistantGangguanText(originalMessage)) {
    reply = reply
      .replace(/^halo[,!\s]*(kak|bapak\/ibu|bapak|ibu)?[,!\s]*/i, '')
      .replace(/^perkenalkan[,!\s]*/i, '')
      .replace(/^saya\s+tiara[^.\n]*[.\n]+/i, '')
      .trim();
  }
  reply = sanitizeCustomerVirtualAssistantOrganization(reply).replace(/\n{3,}/g, '\n\n').trim();

  return reply || buildCustomerVirtualAssistantSafeReply(originalMessage, count, hasMedia);
}

export function buildCustomerVirtualAssistantSafeReply(message: string, count: number, hasMedia: boolean) {
  message = String(message || '').toLowerCase();
  count = Number(count || 1) || 1;

  let lines;
  if (hasMedia) {
    lines = [[
      buildCustomerVirtualAssistantOpening(),
      '',
      'Foto/media sudah diterima.',
      'Jika media tersebut terkait gangguan layanan air, silakan pilih tombol *Buat Aduan* agar laporan tercatat dan dapat ditindaklanjuti.'
    ].join('\n')];
  } else if (isCustomerVirtualAssistantAduanHelpText(message)) {
    lines = [buildCustomerVirtualAssistantAduanHelpReply(message)];
  } else if (isCustomerVirtualAssistantGangguanText(message)) {
    lines = [buildCustomerVirtualAssistantGangguanReply(message)];
  } else if (isCustomerVirtualAssistantTagihanText(message)) {
    lines = [buildCustomerVirtualAssistantTagihanReply(message)];
  } else if (isCustomerVirtualAssistantStatusText(message)) {
    lines = [buildCustomerVirtualAssistantStatusReply(message)];
  } else if (isCustomerVirtualAssistantFeatureQuestion(message)) {
    lines = [buildCustomerVirtualAssistantFeatureMenuReply(message)];
  } else if (isCustomerVirtualAssistantInfoText(message)) {
    lines = [buildCustomerVirtualAssistantInfoReply(message)];
  } else {
    lines = [buildCustomerVirtualAssistantUnknownReply(count)];
  }

  return lines.join('\n');
}

export function buildCustomerVirtualAssistantThirdFallbackReply() {
  return [
    'Saya belum dapat memastikan kebutuhan Anda dari pesan tersebut.',
    '',
    'Silakan pilih salah satu layanan berikut:',
    '1. Buat Aduan',
    '2. Cek Status Aduan',
    '3. Cek Tagihan',
    '4. Info Layanan',
    '',
    'Jika ingin dibantu admin, silakan ketik *Hubungi Admin*.'
  ].join('\n');
}



// =====================================================================
// PINTU MASUK (handleCustomerVirtualAssistantFreeText_)
// =====================================================================

export interface CustomerAiResult {
  reply: string;
  action: string;
  navButtons: ReplyButton[];
  interactiveMenu: boolean;
  includeAdmin: boolean;
  /** STATUS = buka sesi tunggu ID aduan; lainnya kembali ke MAIN. */
  primary: string;
}

/** shouldInvokeCustomerVirtualAssistant_: perintah tegas tetap diproses bot, bukan asisten. */
export function shouldInvokeCustomerVirtualAssistant(message: string, hasMedia: boolean, state: string): boolean {
  const lower = String(message || "").trim().toLowerCase();
  if (state && state.toUpperCase() !== "MAIN") return false;
  if (!lower && !hasMedia) return false;
  if (hasMedia) return true;
  if (/^[1-9]$/.test(lower)) return false;
  if (["menu", "menu utama", "home", "mulai", "start", "/start", "batal", "cancel", "reset", "ulang"].includes(lower)) return false;
  if (["admin", "cs", "operator"].includes(lower) || /hubungi admin|chat admin|butuh admin|minta admin|customer service/.test(lower)) return false;
  if (isCekTagihanCommand(lower) || isBuatAduanCommand(lower)) return false;
  if (extractAduanIdFromText(message)) return false;
  if (["status", "cek", "cek status", "cek status aduan", "riwayat", "lihat"].includes(lower)) return false;
  return true;
}

const introKey = (phone: string) => `CUSTOMER_AI_INTRO_SHOWN_${phone}_${getWitaClockParts().dateKey}`;

/** Perkenalan TIARA hanya sekali per nomor per hari. */
async function applyIntroOnce(phone: string, reply: string): Promise<string> {
  const text = String(reply || "").trim();
  if (!text) return "";
  if (await isBlockedKey(introKey(phone))) return stripCustomerVirtualAssistantOpening(text) || text;
  if (customerVirtualAssistantReplyHasIntro(text)) await setBlockKey(introKey(phone), 86400);
  return text;
}

/**
 * Mengembalikan null bila asisten tidak boleh/bisa menjawab (nonaktif, kunci kosong, AI gagal),
 * sehingga pemanggil memakai menu otomatis seperti biasa.
 * `count` = urutan pesan tidak dikenali (1, 2, 3...).
 */
export async function handleCustomerVirtualAssistant(
  phone: string,
  rawMessage: string,
  hasMedia: boolean,
  state: string,
  rawCount: number
): Promise<CustomerAiResult | null> {
  const message = String(rawMessage || "").trim();
  if (!shouldInvokeCustomerVirtualAssistant(message, hasMedia, state)) return null;
  const cfg = await getAiConfig();
  if (!cfg.customerEnabled || !cfg.apiKey) return null;

  const count = Math.min(Math.max(rawCount, 1), 3);
  const primary = inferCustomerVirtualAssistantPrimary(message, hasMedia);

  // Maksud yang dikenali dijawab dengan teks baku, tanpa memanggil AI.
  const direct = buildCustomerVirtualAssistantDirectReply(message, count, hasMedia);
  if (direct && direct.reply) {
    const reply = await applyIntroOnce(phone, normalizeVirtualAssistantReply(direct.reply));
    return {
      reply,
      action: "CUSTOMER_VIRTUAL_ASSISTANT_DIRECT_REPLY",
      navButtons: direct.navButtons || buildCustomerVirtualAssistantMenuButtons(primary, count),
      interactiveMenu: Boolean(direct.interactiveMenu),
      includeAdmin: Boolean(direct.includeAdmin),
      primary,
    };
  }

  const mediaNote = hasMedia ? "Pelanggan mengirim media/foto/lokasi, bukan teks biasa." : "";
  const res = await callSharedAi([{ role: "user", content: buildCustomerVirtualAssistantUserPrompt(message, count, mediaNote) }], {
    system: buildCustomerVirtualAssistantSystemPrompt(count, mediaNote),
    maxTokens: 120,
    temperature: 0,
  });
  let aiReply = res.success ? normalizeVirtualAssistantReply(res.text || "") : "";
  // API error/timeout/limit: jangan memaksa jawaban, kembali ke menu lama.
  if (!aiReply) return null;

  // Pagar: jawaban yang keluar dari layanan PERUMDA diganti teks baku.
  aiReply = enforceCustomerVirtualAssistantScope(aiReply, message, count, hasMedia);
  aiReply = await applyIntroOnce(phone, aiReply);
  if (count < 3) aiReply = stripAdminSuggestionBeforeThird(aiReply);
  if (count >= 2 && !aiReply.toLowerCase().includes("hubungi admin")) {
    aiReply += "\n\nJika masih bingung, silakan ketik *Hubungi Admin*.";
  }

  const showMenu =
    !primary || isCustomerVirtualAssistantFeatureQuestion(message) || isCustomerVirtualAssistantClearlyOutsideContext(message);
  return {
    reply: aiReply,
    action: "CUSTOMER_VIRTUAL_ASSISTANT_REPLY",
    navButtons: buildCustomerVirtualAssistantMenuButtons(primary, count),
    interactiveMenu: showMenu,
    includeAdmin: count >= 2 && showMenu,
    primary,
  };
}
