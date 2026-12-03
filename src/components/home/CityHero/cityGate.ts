// Peyzaj shader'larında bölüm sınırlama. Zemin shader'ları (park, okul, hastane...) plakadaki her pikselde bütün bölümleri
// (meydanlar, yollar, çizgiler, havuzlar) hesaplıyordu; ekran kartında karenin en pahalı işi buydu (ölçüm 2026-12-03:
// bilim merkezine orta mesafeden bakarken bir kare 37.6 ms'den 11.7 ms'ye indi). Bölüm, katkısının sıfırdan büyük
// olabileceği kutunun içinde hesaplanır, dışında atlanır.
//
// Görüntü değişmez: kutu, bölümdeki bütün karışım ağırlıklarının kesinlikle sıfır olduğu yerin dışında kalacak kadar geniş
// tutulur. In(d, aa) = 1 - smoothstep(-aa, aa, d), d >= aa'da tam 0'dır ve mix(c, x, 0) tam c'dir. margin bölümün kendi
// payıdır (köşe yuvarlatması kutunun içinde kaldığı için gerekmez; gürültüyle kayan kenar, bant kalınlığı, dışa taşan
// çizgi gerekir), kenar yumuşatma payı (aa) her zaman eklenir. Dallanmanın içinde türev (fwidth) kullanılmaz, gerekenler
// dallanmadan önce hesaplanır. Bütün peyzaj shader'larında konum `p`, yumuşatma payı `aa` adını taşır.

export interface GateBox {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Kutuların hepsini kapsayan kutu. */
export function unionBoxes(...boxes: GateBox[]): GateBox {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    z0: Math.min(...boxes.map((b) => b.z0)),
    z1: Math.max(...boxes.map((b) => b.z1)),
  };
}

/** Noktaların (x, z) hepsini kapsayan kutu. */
export function pointsBox(points: readonly (readonly [number, number])[]): GateBox {
  return {
    x0: Math.min(...points.map(([x]) => x)),
    x1: Math.max(...points.map(([x]) => x)),
    z0: Math.min(...points.map(([, z]) => z)),
    z1: Math.max(...points.map(([, z]) => z)),
  };
}

/** Merkezi (x, z), yarıçapı r olan diski kapsayan kutu. */
export function discBox(x: number, z: number, r: number): GateBox {
  return { x0: x - r, x1: x + r, z0: z - r, z1: z + r };
}

// Sınırlar dışa yuvarlanır: kutu hiçbir zaman olması gerekenden dar olmaz.
const down = (value: number) => (Math.floor(value * 100) / 100).toFixed(2);
const up = (value: number) => (Math.ceil(value * 100) / 100).toFixed(2);

/** Bölümün GLSL kodunu, kutunun margin + aa kadar genişletilmiş halinin içinde çalışacak biçimde sarar. */
export function gate(b: GateBox, margin: number, code: string): string {
  return `if (p.x > ${down(b.x0 - margin)} - aa && p.x < ${up(b.x1 + margin)} + aa && p.y > ${down(b.z0 - margin)} - aa && p.y < ${up(b.z1 + margin)} + aa) {
      ${code}
    }`;
}
