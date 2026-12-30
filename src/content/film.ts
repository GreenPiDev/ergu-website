/**
 * Ana sayfadaki video: YouTube kimliği ve yerel kapak görseli. Video değişince yalnızca bu dosya (ve kapak) değişir.
 * Kapak YouTube'un kapağından üretilip `public/img/home/` altına konur: sayfa açılırken YouTube'a istek gitmez,
 * oynatıcı yalnızca ziyaretçi videoyu açınca yüklenir.
 */
export const HOME_FILM = {
  youtubeId: 'cJXCIv2wbF0',
  poster: {
    avif: '/img/home/film-poster.avif',
    webp: '/img/home/film-poster.webp',
    width: 640,
    height: 360,
  },
} as const;

/** Çerezsiz YouTube oynatıcısı: açılınca sesli başlar, sonunda yalnızca aynı kanalın videoları önerilir. */
export function getFilmEmbedUrl(language: string): string {
  const params = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1', hl: language });
  return `https://www.youtube-nocookie.com/embed/${HOME_FILM.youtubeId}?${params.toString()}`;
}
