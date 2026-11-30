/** PDF boyutu, aktif dile göre biçimlenmiş megabayt (ör. "11,9" / "11.9"). */
export function formatFileSize(bytes: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / 1_000_000);
}
