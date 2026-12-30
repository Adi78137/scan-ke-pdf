import { describe, it, expect } from 'vitest';
import {
  buildDocx,
  buildDocumentXml,
  buildStylesXml,
  buildWordDocument,
  crc32,
  defaultWordBase,
  itemsToLines,
  wordFilename,
  xmlEscape,
  zipStore,
} from '../src/word.js';

const item = (str, x, y, opts = {}) => ({ str, x, y, width: opts.width ?? str.length * 5, size: opts.size ?? 11, ...opts });

describe('nama file Word', () => {
  it('strips .pdf and .docx, keeps the original name as default', () => {
    expect(defaultWordBase('Laporan Akhir.pdf')).toBe('Laporan Akhir');
    expect(defaultWordBase('surat.PDF')).toBe('surat');
    expect(defaultWordBase('arsip.docx')).toBe('arsip');
    expect(wordFilename('laporan', 'Laporan.pdf')).toBe('laporan.docx');
    expect(wordFilename('laporan.docx', 'Laporan.pdf')).toBe('laporan.docx');
  });

  it('cleans invalid characters and falls back when empty or unusable', () => {
    expect(defaultWordBase('a/b:c?.pdf')).toBe('a-b-c');
    expect(defaultWordBase('.pdf')).toBe('dokumen');
    expect(defaultWordBase('???.pdf')).toBe('dokumen');
    expect(wordFilename('   ', 'Laporan.pdf')).toBe('Laporan.docx');
    expect(wordFilename('...', 'x.pdf')).toBe('x.docx');
    expect(wordFilename('a/b', 'x.pdf')).toBe('a-b.docx');
    expect(defaultWordBase(`${'a'.repeat(100)}.pdf`)).toBe('a'.repeat(80));
  });
});

describe('itemsToLines', () => {
  it('groups items on the same baseline, sorts top to bottom then left to right', () => {
    const lines = itemsToLines([
      item('bawah', 50, 700),
      item('kanan', 120, 760),
      item('kiri', 50, 760),
      item('atas', 50, 790),
    ]);
    expect(lines.map((l) => l.text)).toEqual(['atas', 'kiri kanan', 'bawah']);
  });

  it('inserts a space only when the gap or raw spacing calls for it', () => {
    const lines = itemsToLines([
      item('Hello', 50, 700, { width: 24 }),
      item('world', 77, 700, { width: 25 }),
      item('plain', 50, 680, { width: 25 }),
      item('joined', 76, 680, { width: 30 }),
      item('spaced ', 50, 660, { width: 35 }),
      item('next', 85, 660, { width: 20 }),
    ]);
    expect(lines.map((l) => l.text)).toEqual(['Hello world', 'plainjoined', 'spaced next']);
  });

  it('keeps style runs, merging only identical neighbours', () => {
    const lines = itemsToLines([
      item('Judul ', 50, 760, { size: 16, bold: true, width: 50 }),
      item('miring', 100, 760, { size: 11, italic: true, width: 30 }),
      item(' dan ', 135, 760, { size: 11, width: 22 }),
      item('tebal', 157, 760, { size: 11, bold: true, width: 28 }),
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toBe('Judul miring dan tebal');
    expect(lines[0].runs.map((r) => [r.text, r.bold, r.italic])).toEqual([
      ['Judul', true, false],
      [' miring', false, true],
      [' dan', false, false],
      [' tebal', true, false],
    ]);
  });

  it('skips empty items and falls back for missing coordinates', () => {
    const lines = itemsToLines([item('   ', 10, 10), { str: 'tanpa posisi' }]);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toBe('tanpa posisi');
    expect(itemsToLines([])).toEqual([]);
  });
});

describe('buildWordDocument', () => {
  const line = (text, y, opts = {}) => ({
    text,
    x: opts.x ?? 50,
    y,
    size: opts.size ?? 11,
    runs: [{ text, bold: !!opts.bold, italic: !!opts.italic, size: opts.size ?? 11 }],
  });

  it('merges body lines into paragraphs on tight spacing and splits on large gaps', () => {
    const page = [
      line('Baris pertama', 700),
      line('masih paragraf sama.', 687),
      line('Paragraf baru setelah jeda.', 640),
    ];
    const { blocks, bodySize } = buildWordDocument([page]);
    expect(bodySize).toBe(11);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].runs.map((r) => r.text).join('')).toBe('Baris pertama masih paragraf sama.');
    expect(blocks[1].runs[0].text).toBe('Paragraf baru setelah jeda.');
  });

  it('splits a paragraph when the next line is indented more than 12 pt', () => {
    const page = [line('Awal paragraf.', 700), line('Masih lanjut.', 687), line('Paragraf menjorok.', 674, { x: 66 })];
    const { blocks } = buildWordDocument([page]);
    expect(blocks).toHaveLength(2);
    expect(blocks[1].runs[0].text).toBe('Paragraf menjorok.');
  });

  it('joins hyphenated lowercase line ends without the hyphen', () => {
    const page = [line('kata yang ter-', 700), line('putus di sini.', 687)];
    const { blocks } = buildWordDocument([page]);
    expect(blocks[0].runs.map((r) => r.text).join('')).toBe('kata yang terputus di sini.');
  });

  it('keeps the hyphen when the next line starts uppercase', () => {
    const page = [line('Jakarta-', 700), line('Bandung', 687)];
    const { blocks } = buildWordDocument([page]);
    expect(blocks[0].runs.map((r) => r.text).join('')).toBe('Jakarta-Bandung');
  });

  it('turns large lines into Heading 1 and medium lines into Heading 2', () => {
    const page = [
      line('Judul Utama', 760, { size: 22 }),
      line('Subjudul Bagian', 735, { size: 15 }),
      ...Array.from({ length: 4 }, (_, i) => line('Isi dokumen biasa yang cukup panjang.', 700 - i * 13)),
      line('Judul Kedua', 620, { size: 22 }),
      line('Isi lagi.', 607),
    ];
    const { blocks, bodySize } = buildWordDocument([page]);
    expect(bodySize).toBe(11);
    expect(blocks.map((b) => `${b.type}:${b.level}`)).toEqual([
      'heading:1',
      'heading:2',
      'paragraph:0',
      'heading:1',
      'paragraph:0',
    ]);
    expect(blocks[0].runs[0].text).toBe('Judul Utama');
    expect(blocks[1].runs[0].text).toBe('Subjudul Bagian');
    expect(blocks[2].runs[0].text).toBe(
      Array.from({ length: 4 }, () => 'Isi dokumen biasa yang cukup panjang.').join(' '),
    );
    expect(blocks[4].runs[0].text).toBe('Isi lagi.');
  });

  it('merges consecutive heading lines of the same level when tight', () => {
    const page = [
      line('Judul yang', 760, { size: 22 }),
      line('panjang dua baris', 732, { size: 22 }),
      line('Isi.', 705),
      ...Array.from({ length: 4 }, (_, i) => line('Isi dokumen biasa yang cukup panjang.', 692 - i * 13)),
    ];
    const { blocks } = buildWordDocument([page]);
    expect(blocks[0].type).toBe('heading');
    expect(blocks[0].runs.map((r) => r.text).join('')).toBe('Judul yang panjang dua baris');
  });

  it('inserts a page break between non-empty pages and skips empty pages', () => {
    const page1 = [line('Halaman satu.', 700)];
    const page2 = [];
    const page3 = [line('Halaman tiga.', 700)];
    const { blocks } = buildWordDocument([page1, page2, page3]);
    expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'pageBreak', 'paragraph']);
  });

  it('merges runs with the same format across joined lines', () => {
    const page = [
      line('Kalimat', 700),
      { ...line('tebal', 687), runs: [{ text: 'tebal', bold: true, italic: false, size: 11 }] },
      line('lanjut', 674),
    ];
    const { blocks } = buildWordDocument([page]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].runs.map((r) => [r.text, r.bold])).toEqual([
      ['Kalimat ', false],
      ['tebal ', true],
      ['lanjut', false],
    ]);
  });
});

describe('xmlEscape', () => {
  it('escapes markup characters and drops invalid XML characters and lone surrogates', () => {
    expect(xmlEscape('a < b & "c" \'d\'')).toBe('a &lt; b &amp; &quot;c&quot; &apos;d&apos;');
    expect(xmlEscape('ok\u0000\u0008\u001f\uFFFE')).toBe('ok');
    expect(xmlEscape('emoji 😀')).toBe('emoji 😀');
    expect(xmlEscape('a\uD800b')).toBe('ab');
    expect(xmlEscape(null)).toBe('');
  });
});

describe('buildDocumentXml', () => {
  it('writes paragraphs, headings, runs, sizes, and page breaks', () => {
    const xml = buildDocumentXml([
      { type: 'heading', level: 1, runs: [{ text: 'Judul & Co', bold: true, italic: false, size: 22 }] },
      {
        type: 'paragraph',
        level: 0,
        runs: [
          { text: 'Biasa ', bold: false, italic: false, size: 11 },
          { text: 'tebal', bold: true, italic: false, size: 11 },
          { text: ' miring', bold: false, italic: true, size: 11 },
          { text: ' besar', bold: false, italic: false, size: 14 },
        ],
      },
      { type: 'pageBreak' },
      { type: 'paragraph', level: 0, runs: [{ text: 'Halaman dua', bold: false, italic: false, size: 11 }] },
    ]);
    expect(xml).toContain('<w:pStyle w:val="Heading1"/>');
    expect(xml).toContain('<w:t xml:space="preserve">Judul &amp; Co</w:t>');
    expect(xml).toContain('<w:r><w:rPr><w:b/><w:bCs/></w:rPr><w:t xml:space="preserve">tebal</w:t></w:r>');
    expect(xml).toContain('<w:r><w:rPr><w:i/><w:iCs/></w:rPr><w:t xml:space="preserve"> miring</w:t></w:r>');
    expect(xml).toContain('<w:sz w:val="28"/><w:szCs w:val="28"/>');
    expect(xml).toContain('<w:br w:type="page"/>');
    expect(xml).toContain('<w:pgSz w:w="11906" w:h="16838"/>');
    expect(xml.match(/<w:p>/g)?.length).toBe(1 + 1 + 1 + 1);
  });

  it('uses the Normal style for body runs at 11 pt without explicit size', () => {
    const xml = buildDocumentXml([{ type: 'paragraph', level: 0, runs: [{ text: 'Halo', bold: false, italic: false, size: 11 }] }]);
    expect(xml).toContain('<w:r><w:t xml:space="preserve">Halo</w:t></w:r>');
    expect(xml).not.toContain('<w:sz ');
  });
});

describe('buildStylesXml', () => {
  it('defines Normal, Heading1, and Heading2 with the agreed sizes', () => {
    const xml = buildStylesXml();
    expect(xml).toContain('w:styleId="Normal"');
    expect(xml).toContain('w:styleId="Heading1"');
    expect(xml).toContain('w:styleId="Heading2"');
    expect(xml).toContain('w:ascii="Calibri"');
    expect(xml).toContain('<w:sz w:val="22"/>');
    expect(xml).toContain('<w:sz w:val="32"/>');
    expect(xml).toContain('<w:sz w:val="26"/>');
  });
});

describe('ZIP dan dokumen', () => {
  it('computes CRC32 like the standard', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('stores entries with local headers, central directory, and EOCD', () => {
    const zip = zipStore([
      { name: 'a.txt', data: 'halo' },
      { name: 'b.bin', data: new Uint8Array([1, 2, 3]) },
    ]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(0, true) && view.getUint16(8, true)).toBe(0); // metode STORE
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zip.length - 12, true)).toBe(2);
    const hasName = (name) => {
      const bytes = new TextEncoder().encode(name);
      outer: for (let i = 0; i <= zip.length - bytes.length; i += 1) {
        for (let j = 0; j < bytes.length; j += 1) if (zip[i + j] !== bytes[j]) continue outer;
        return true;
      }
      return false;
    };
    expect(hasName('a.txt')).toBe(true);
    expect(hasName('b.bin')).toBe(true);
  });

  it('builds a docx package with all five required parts', () => {
    const bytes = buildDocx([{ type: 'paragraph', level: 0, runs: [{ text: 'Halo', bold: false, italic: false, size: 11 }] }]);
    const text = new TextDecoder().decode(bytes);
    for (const part of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels']) {
      expect(text).toContain(part);
    }
    expect(text).toContain('Halo');
  });
});
