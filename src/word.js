// Aturan murni PDF ke Word: nama file, baris, paragraf/judul, XML OOXML, dan ZIP tanpa kompresi.

// ---------- Nama file ----------

const INVALID_FILENAME = /[\\/:*?"<>|\u0000-\u001f]/g;

function cleanName(input) {
  return String(input ?? '')
    .trim()
    .replace(/\.(pdf|docx)$/i, '')
    .replace(INVALID_FILENAME, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .slice(0, 80)
    .replace(/[.\-\s]+$/g, '');
}

export function defaultWordBase(sourceName) {
  const base = cleanName(sourceName);
  return /[\p{L}\p{N}]/u.test(base) ? base : 'dokumen';
}

export function wordFilename(input, sourceName) {
  let base = cleanName(input);
  if (!/[\p{L}\p{N}]/u.test(base)) base = defaultWordBase(sourceName);
  return `${base}.docx`;
}

// ---------- Baris dan paragraf ----------

function weightedMedian(pairs) {
  const list = pairs.filter(([value, weight]) => Number.isFinite(value) && weight > 0).sort((a, b) => a[0] - b[0]);
  const total = list.reduce((sum, [, weight]) => sum + weight, 0);
  if (!total) return 0;
  let seen = 0;
  for (const [value, weight] of list) {
    seen += weight;
    if (seen >= total / 2) return value;
  }
  return list[list.length - 1][0];
}

// Item: { str, x, y (baseline, makin atas makin besar), width, size, bold, italic }.
export function itemsToLines(items) {
  const prepared = [];
  for (const it of items ?? []) {
    const raw = String(it?.str ?? '');
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const size = Number.isFinite(it.size) && it.size > 0 ? it.size : 10;
    prepared.push({
      text,
      raw,
      x: Number.isFinite(it.x) ? it.x : 0,
      y: Number.isFinite(it.y) ? it.y : 0,
      width: Number.isFinite(it.width) && it.width > 0 ? it.width : 0,
      size,
      bold: !!it.bold,
      italic: !!it.italic,
    });
  }
  prepared.sort((a, b) => b.y - a.y || a.x - b.x);

  const rows = [];
  for (const it of prepared) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - it.y) <= 0.5 * Math.max(row.size, it.size)) {
      row.items.push(it);
    } else {
      rows.push({ y: it.y, size: it.size, items: [it] });
    }
  }

  return rows.map((row) => {
    row.items.sort((a, b) => a.x - b.x);
    let text = '';
    const runs = [];
    let prev = null;
    for (const it of row.items) {
      const gap = prev ? it.x - (prev.x + prev.width) : 0;
      const space = !!prev && (/\s$/.test(prev.raw) || /^\s/.test(it.raw) || gap > 0.2 * Math.max(prev.size, it.size));
      if (space) text += ' ';
      text += it.text;
      const last = runs[runs.length - 1];
      const same = last && last.bold === it.bold && last.italic === it.italic && Math.abs(last.size - it.size) <= 0.3;
      if (same) last.text += (space ? ' ' : '') + it.text;
      else runs.push({ text: (space ? ' ' : '') + it.text, bold: it.bold, italic: it.italic, size: it.size });
      prev = it;
    }
    return {
      text,
      x: row.items[0].x,
      y: row.y,
      size: weightedMedian(row.items.map((it) => [it.size, it.text.length])),
      runs,
    };
  });
}

function headingLevel(size, bodySize) {
  if (size >= bodySize * 1.45) return 1;
  if (size >= bodySize * 1.15) return 2;
  return 0;
}

function mergeRuns(target, runs) {
  for (const run of runs) {
    const last = target[target.length - 1];
    if (last && last.bold === run.bold && last.italic === run.italic && Math.abs(last.size - run.size) <= 0.3) {
      last.text += run.text;
    } else {
      target.push({ ...run });
    }
  }
}

// Sambungkan baris ke paragraf yang sedang terbuka; tanda hubung di ujung baris dibuang bila kata berlanjut.
function joinLine(target, prevText, line) {
  const endsHyphen = /-$/.test(prevText);
  if (endsHyphen && /^[a-z\u00e0-\u00ff]/.test(line.text)) {
    const last = target[target.length - 1];
    if (last) {
      last.text = last.text.replace(/-$/, '');
      if (!last.text) target.pop();
    }
  } else if (!endsHyphen && target.length) {
    const last = target[target.length - 1];
    if (!/\s$/.test(last.text) && !/^\s/.test(line.runs[0]?.text ?? '')) last.text += ' ';
  }
  mergeRuns(target, line.runs);
}

function buildPageBlocks(lines, bodySize) {
  const blocks = [];
  let current = null;
  let prev = null;

  for (const line of lines) {
    const level = headingLevel(line.size, bodySize);
    if (level > 0) {
      const continues =
        current && current.type === 'heading' && current.level === level && prev && prev.y - line.y <= 1.7 * Math.max(prev.size, line.size);
      if (continues) {
        joinLine(current.runs, prev.text, line);
      } else {
        current = { type: 'heading', level, runs: [] };
        mergeRuns(current.runs, line.runs);
        blocks.push(current);
      }
      prev = line;
      continue;
    }

    if (current && current.type === 'paragraph' && prev) {
      const gap = prev.y - line.y;
      const indented = line.x - prev.x > 12;
      if (gap >= 0 && gap <= 1.5 * Math.max(prev.size, line.size) && !indented) {
        joinLine(current.runs, prev.text, line);
        prev = line;
        continue;
      }
    }

    current = { type: 'paragraph', level: 0, runs: [] };
    mergeRuns(current.runs, line.runs);
    blocks.push(current);
    prev = line;
  }
  return blocks;
}

// linePages: array halaman, masing-masing berisi baris hasil itemsToLines (boleh kosong).
export function buildWordDocument(linePages) {
  const all = linePages.flat();
  const bodySize = weightedMedian(all.map((line) => [line.size, Math.max(1, line.text.length)])) || 11;
  const blocks = [];
  let first = true;
  for (const lines of linePages) {
    const pageBlocks = buildPageBlocks(lines, bodySize);
    if (!pageBlocks.length) continue;
    if (!first) blocks.push({ type: 'pageBreak' });
    blocks.push(...pageBlocks);
    first = false;
  }
  return { blocks, bodySize };
}

// ---------- XML OOXML ----------

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const NORMAL_HALF_POINTS = 22; // Calibri 11 pt

export function xmlEscape(value) {
  return String(value ?? '')
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, (m) => (m.length === 2 ? m : ''))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function runXml(run, heading) {
  const text = xmlEscape(run.text);
  if (!text) return '';
  const props = [];
  if (run.bold) props.push('<w:b/><w:bCs/>');
  if (run.italic) props.push('<w:i/><w:iCs/>');
  if (!heading && Number.isFinite(run.size) && run.size > 0) {
    const halfPoints = Math.min(3276, Math.max(2, Math.round(run.size * 2)));
    if (halfPoints !== NORMAL_HALF_POINTS) props.push(`<w:sz w:val="${halfPoints}"/><w:szCs w:val="${halfPoints}"/>`);
  }
  const rPr = props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
  return `<w:r>${rPr}<w:t xml:space="preserve">${text}</w:t></w:r>`;
}

const PAGE_BREAK = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
const SECT_PR =
  '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>';

export function buildDocumentXml(blocks) {
  const body = (blocks ?? [])
    .map((block) => {
      if (block.type === 'pageBreak') return PAGE_BREAK;
      const heading = block.type === 'heading';
      const pPr = heading ? `<w:pPr><w:pStyle w:val="Heading${block.level}"/></w:pPr>` : '';
      const runs = block.runs.map((run) => runXml(run, heading)).join('');
      return `<w:p>${pPr}${runs}</w:p>`;
    })
    .join('');
  return `${XML_HEADER}<w:document xmlns:w="${W_NS}"><w:body>${body}${SECT_PR}</w:body></w:document>`;
}

export function buildStylesXml() {
  return (
  `${XML_HEADER}<w:styles xmlns:w="${W_NS}">` +
  '<w:docDefaults><w:rPrDefault><w:rPr>' +
  '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="id-ID"/>' +
  '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="160"/><w:outlineLvl w:val="0"/></w:pPr>' +
  '<w:rPr><w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
  '<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="280" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr>' +
  '<w:rPr><w:b/><w:bCs/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>' +
  '</w:styles>'
  );
}

const CONTENT_TYPES_XML =
  `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '</Types>';

const ROOT_RELS_XML =
  `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '</Relationships>';

const DOC_RELS_XML =
  `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '</Relationships>';

// ---------- ZIP (metode STORE, CRC32) ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(files) {
  const encoder = new TextEncoder();
  const entries = files.map((file) => ({
    name: encoder.encode(file.name),
    data: typeof file.data === 'string' ? encoder.encode(file.data) : file.data,
  }));
  const DOS_TIME = 0;
  const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
  const localSize = entries.reduce((sum, e) => sum + 30 + e.name.length + e.data.length, 0);
  const centralSize = entries.reduce((sum, e) => sum + 46 + e.name.length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let offset = 0;
  const offsets = [];
  for (const entry of entries) {
    offsets.push(offset);
    const crc = crc32(entry.data);
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 0x0800, true);
    view.setUint16(offset + 8, 0, true);
    view.setUint16(offset + 10, DOS_TIME, true);
    view.setUint16(offset + 12, DOS_DATE, true);
    view.setUint32(offset + 14, crc, true);
    view.setUint32(offset + 18, entry.data.length, true);
    view.setUint32(offset + 22, entry.data.length, true);
    view.setUint16(offset + 26, entry.name.length, true);
    view.setUint16(offset + 28, 0, true);
    out.set(entry.name, offset + 30);
    out.set(entry.data, offset + 30 + entry.name.length);
    offset += 30 + entry.name.length + entry.data.length;
  }
  const centralStart = offset;
  entries.forEach((entry, i) => {
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 20, true);
    view.setUint16(offset + 8, 0x0800, true);
    view.setUint16(offset + 10, 0, true);
    view.setUint16(offset + 12, DOS_TIME, true);
    view.setUint16(offset + 14, DOS_DATE, true);
    view.setUint32(offset + 16, crc32(entry.data), true);
    view.setUint32(offset + 20, entry.data.length, true);
    view.setUint32(offset + 24, entry.data.length, true);
    view.setUint16(offset + 28, entry.name.length, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, 0, true);
    view.setUint32(offset + 42, offsets[i], true);
    out.set(entry.name, offset + 46);
    offset += 46 + entry.name.length;
  });
  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, entries.length, true);
  view.setUint16(offset + 10, entries.length, true);
  view.setUint32(offset + 12, offset - centralStart, true);
  view.setUint32(offset + 16, centralStart, true);
  view.setUint16(offset + 20, 0, true);
  return out;
}

export function buildDocx(blocks) {
  return zipStore([
    { name: '[Content_Types].xml', data: CONTENT_TYPES_XML },
    { name: '_rels/.rels', data: ROOT_RELS_XML },
    { name: 'word/document.xml', data: buildDocumentXml(blocks) },
    { name: 'word/styles.xml', data: buildStylesXml() },
    { name: 'word/_rels/document.xml.rels', data: DOC_RELS_XML },
  ]);
}
