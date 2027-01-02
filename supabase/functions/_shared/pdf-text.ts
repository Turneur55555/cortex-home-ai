// Le texte d'un PDF imprimé par Chromium, avec la place exacte de chaque morceau. Ni IA, ni réseau.
//
// Chromium écrit toujours ses objets, ses polices et ses dessins de la même façon : le lire demande
// peu de code. Un PDF venu d'ailleurs rend une liste vide, jamais un texte à moitié lu.

/** Un morceau de texte. Les distances sont en points, depuis le coin haut gauche de la page. */
export interface PdfText {
  page: number;
  text: string;
  left: number;
  /** La ligne sur laquelle le texte est posé. */
  baseline: number;
  width: number;
  /** La taille de la police. */
  size: number;
}

type Bytes = Uint8Array<ArrayBuffer>;
type Matrix = readonly [number, number, number, number, number, number];

/** Un caractère par octet. `TextDecoder("latin1")` en remplacerait certains. */
function oneCharPerByte(bytes: Bytes): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32_768) {
    text += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  }
  return text;
}

async function inflate(bytes: Bytes): Promise<Bytes> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];
const numbers = (texts: string[]) => texts.map(Number);

/** Les codes d'une police, et le caractère que chacun dessine. */
function readGlyphs(cmap: string): Map<string, string> {
  const glyphs = new Map<string, string>();
  const char = (hex: string) =>
    String.fromCharCode(...hex.match(/.{4}/g)!.map((unit) => parseInt(unit, 16)));
  for (const [, block] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, code, target] of block.matchAll(/<(\w{4})> <((?:\w{4})+)>/g)) {
      glyphs.set(code, char(target));
    }
  }
  for (const [, block] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, from, to, target] of block.matchAll(/<(\w{4})> <(\w{4})> <(\w{4})>/g)) {
      const first = parseInt(from, 16);
      for (let code = first; code <= parseInt(to, 16); code++) {
        const hex = code.toString(16).toUpperCase().padStart(4, "0");
        glyphs.set(hex, String.fromCharCode(parseInt(target, 16) + code - first));
      }
    }
  }
  return glyphs;
}

/** La largeur moyenne d'un caractère, en part de la taille : ne sert qu'au dernier d'un morceau. */
const GLYPH_WIDTH = 0.55;

/** Suit les opérateurs d'une page : où le dessin est placé, quelle police, quels caractères. */
function readPage(
  content: string,
  page: number,
  height: number,
  fonts: Map<string, Map<string, string>>,
): PdfText[] {
  const found: PdfText[] = [];
  const saved: Matrix[] = [];
  let place: Matrix = [1, 0, 0, 1, 0, 0];
  let glyphs: Map<string, string> | undefined;
  let fontSize = 0;
  let current: PdfText | null = null;
  /** De combien le stylo a avancé, et ce qu'il a écrit depuis son dernier déplacement. */
  let moved = 0;
  let sinceMove = 0;
  let scale = 1;

  const finish = () => {
    const text = current?.text.trim();
    if (current && text) {
      const width = (moved + sinceMove * GLYPH_WIDTH * fontSize) * scale;
      found.push({ ...current, text, width });
    }
    current = null;
  };

  for (const line of content.split("\n")) {
    let match: RegExpExecArray | null;
    if (line === "q") saved.push(place);
    else if (line === "Q") place = saved.pop() ?? place;
    else if ((match = /^(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (cm|Tm)$/.exec(line))) {
      const matrix = multiply(numbers(match.slice(1, 7)) as unknown as Matrix, place);
      if (match[7] === "cm") place = matrix;
      else {
        finish();
        scale = Math.hypot(matrix[0], matrix[1]);
        moved = 0;
        sinceMove = 0;
        current = {
          page,
          text: "",
          left: matrix[4],
          baseline: height - matrix[5],
          width: 0,
          size: fontSize * scale,
        };
      }
    } else if (line === "ET") finish();
    else if ((match = /^\/(F\d+) (\S+) Tf$/.exec(line))) {
      glyphs = fonts.get(match[1]);
      fontSize = Number(match[2]);
    } else if (current) {
      // « 27 0 Td <00A9> Tj » : avancer, puis écrire.
      for (const [, dx, hex] of line.matchAll(/(\S+) \S+ Td|<([0-9A-F]+)> Tj/g)) {
        if (dx) {
          moved += Number(dx);
          sinceMove = 0;
        } else {
          for (const code of hex.match(/.{4}/g) ?? []) {
            current.text += glyphs?.get(code) ?? "?";
            sinceMove += 1;
          }
        }
      }
    }
  }
  return found;
}

/** Tout le texte d'un PDF de Chromium ; une liste vide pour un autre. */
export async function readPdfText(bytes: Bytes): Promise<PdfText[]> {
  const raw = oneCharPerByte(bytes);
  if (!raw.startsWith("%PDF") || !raw.includes("/Producer (Skia/PDF")) return [];

  const objects = new Map<string, { start: number; text: string }>();
  for (const match of raw.matchAll(/(?<=\n)(\d+) 0 obj\n/g)) {
    const start = match.index + match[0].length;
    objects.set(match[1], { start, text: raw.slice(start, raw.indexOf("endobj", start)) });
  }
  const stream = async (id: string): Promise<string> => {
    const { start, text } = objects.get(id)!;
    const head = text.slice(0, text.indexOf("stream\n") + 7);
    const from = start + head.length;
    const body = bytes.subarray(from, from + Number(/\/Length (\d+)/.exec(head)![1]));
    return oneCharPerByte(head.includes("/FlateDecode") ? await inflate(body) : body);
  };

  const glyphsOf = new Map<string, Map<string, string>>();
  for (const [id, { text }] of objects) {
    const map = text.includes("/Type0") && /\/ToUnicode (\d+)/.exec(text);
    if (map) glyphsOf.set(id, readGlyphs(await stream(map[1])));
  }

  const found: PdfText[] = [];
  const pages = [...objects.values()].filter(({ text }) => /\/Type \/Page\b(?!s)/.test(text));
  for (const [index, { text }] of pages.entries()) {
    const height = Number(/\/MediaBox \[\S+ \S+ \S+ (\S+)\]/.exec(text)![1]);
    const fonts = new Map(
      [...text.matchAll(/\/(F\d+) (\d+) 0 R/g)].flatMap(([, name, id]) => {
        const glyphs = glyphsOf.get(id);
        return glyphs ? [[name, glyphs] as const] : [];
      }),
    );
    const content = await stream(/\/Contents (\d+)/.exec(text)![1]);
    found.push(...readPage(content, index + 1, height, fonts));
  }
  return found;
}
