/** Di atas ukuran ini foto dikecilkan di browser sebelum diunggah. */
export const BATAS_KOMPRES_BYTES = 5 * 1024 * 1024;
const TARGET_BYTES = 4 * 1024 * 1024;
const SISI_MAKS = [2560, 2048, 1600, 1280];
const MUTU = [0.85, 0.75, 0.65];

function muatGambar(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Foto tidak bisa dibaca."));
    };
    img.src = url;
  });
}

/**
 * Foto JPG/PNG/WebP di atas 5 MB dikecilkan menjadi JPG (sisi terpanjang maks. 2560 px) sampai di bawah 4 MB.
 * Berkas lain, atau foto yang gagal diolah, dikembalikan apa adanya.
 */
export async function kompresFotoBilaBesar(file: File): Promise<File> {
  if (file.size <= BATAS_KOMPRES_BYTES || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const img = await muatGambar(file);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    let hasil: Blob | null = null;
    for (const sisi of SISI_MAKS) {
      const skala = Math.min(1, sisi / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * skala));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * skala));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const mutu of MUTU) {
        hasil = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", mutu));
        if (hasil && hasil.size <= TARGET_BYTES) break;
      }
      if (hasil && hasil.size <= TARGET_BYTES) break;
    }
    if (!hasil || hasil.size >= file.size) return file;
    const nama = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([hasil], nama, { type: "image/jpeg", lastModified: file.lastModified });
  } catch {
    return file;
  }
}
