export const AVATARS = [
  { id: "red", label: "#7 Kırmızı", src: "/avatars/avatar_red.png" },
  { id: "blue", label: "#3 Mavi", src: "/avatars/avatar_blue.png" },
  { id: "black", label: "#1 Siyah", src: "/avatars/avatar_black.png" },
  { id: "frog", label: "Kurbağa", src: "/avatars/avatar_frog.png" },
  { id: "pink", label: "Pembe Kalp", src: "/avatars/avatar_pink.png" },
  { id: "purple", label: "Mor Şimşek", src: "/avatars/avatar_purple.png" },
  { id: "yellow", label: "Sarı Damalı", src: "/avatars/avatar_yellow.png" },
  { id: "orange", label: "Turuncu Yıldız", src: "/avatars/avatar_orange.png" },
  { id: "white", label: "Beyaz", src: "/avatars/avatar_white.png" },
] as const;

export type PresetAvatar = (typeof AVATARS)[number];

export function isPresetAvatarId(value?: string | null): boolean {
  if (!value) return false;
  return AVATARS.some((item) => item.id === value);
}

export function resolveAvatarSrc(avatar?: string | null): string | null {
  if (!avatar) return null;
  const trimmed = avatar.trim();
  if (!trimmed) return null;

  const preset = AVATARS.find((item) => item.id === trimmed);
  if (preset) {
    return preset.src;
  }

  if (
    trimmed.startsWith("data:image/png;base64,") ||
    trimmed.startsWith("data:image/jpeg;base64,") ||
    trimmed.startsWith("data:image/jpg;base64,") ||
    trimmed.startsWith("data:image/webp;base64,")
  ) {
    return trimmed;
  }

  return null;
}

/**
 * Yüklenen profil fotoğrafını tarayıcı tarafında en-boy oranını koruyarak
 * ortadan kare kırpar ve 256x256 JPEG/WebP veri URL'sine sıkıştırır.
 */
export async function compressAvatarImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Lütfen geçerli bir görsel dosyası seçin (PNG, JPG veya WebP).");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Görsel dosyası en fazla 10 MB olabilir.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Görsel dosyası okunamadı."));
      image.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Tarayıcı görsel işleme desteği bulunamadı.");
    }

    const minSide = Math.min(img.width, img.height);
    const sx = (img.width - minSide) / 2;
    const sy = (img.height - minSide) / 2;

    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    if (dataUrl.length > 350_000) {
      return canvas.toDataURL("image/jpeg", 0.65);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
