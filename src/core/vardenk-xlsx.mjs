// Vardenk Core Module: Pure ECMA-376 OOXML (.xlsx) Generator (zero dependencies)

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function utf8ToBytes(str) {
  const s = String(str ?? '');
  if (typeof TextEncoder === 'function') {
    return new TextEncoder().encode(s);
  }
  const out = [];
  for (let i = 0; i < s.length; i += 1) {
    let code = s.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
      const low = s.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return new Uint8Array(out);
}

export function crc32(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : (input instanceof ArrayBuffer ? new Uint8Array(input) : utf8ToBytes(input));
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function xmlEscape(raw) {
  return String(raw ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetters(colIdx) {
  let n = colIdx + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function sanitizeSheetName(rawName, index, usedNames) {
  let base = String(rawName || '')
    .replace(/[\x00-\x1F\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^'+|'+$/g, '');
  if (!base) {
    base = `Sayfa_${index + 1}`;
  }
  if (base.length > 31) {
    base = base.slice(0, 31).trim();
  }
  let candidate = base;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = `_${suffix}`;
    candidate = `${base.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function getDosDateTime(dateInput) {
  const d = dateInput instanceof Date && !Number.isNaN(dateInput.getTime()) ? dateInput : new Date();
  const year = Math.max(1980, Math.min(2107, d.getFullYear()));
  const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function writeU16LE(view, offset, val) {
  view.setUint16(offset, val & 0xffff, true);
}

function writeU32LE(view, offset, val) {
  view.setUint32(offset, val >>> 0, true);
}

function buildZipStore(entries, nowDate) {
  const { dosTime, dosDate } = getDosDateTime(nowDate);
  const prepared = [];
  let localTotal = 0;
  let centralTotal = 0;

  for (let i = 0; i < entries.length; i += 1) {
    const nameBytes = utf8ToBytes(entries[i].name);
    const dataBytes = entries[i].data instanceof Uint8Array ? entries[i].data : utf8ToBytes(entries[i].data);
    const crc = crc32(dataBytes);
    const localOffset = localTotal;

    prepared.push({ nameBytes, dataBytes, crc, localOffset });
    localTotal += 30 + nameBytes.length + dataBytes.length;
    centralTotal += 46 + nameBytes.length;
  }

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  let pos = 0;

  for (let i = 0; i < prepared.length; i += 1) {
    const item = prepared[i];
    // Local file header (PK\x03\x04)
    writeU32LE(view, pos, 0x04034b50);
    writeU16LE(view, pos + 4, 20);
    writeU16LE(view, pos + 6, 0x0800); // UTF-8 filename flag
    writeU16LE(view, pos + 8, 0); // STORE (uncompressed)
    writeU16LE(view, pos + 10, dosTime);
    writeU16LE(view, pos + 12, dosDate);
    writeU32LE(view, pos + 14, item.crc);
    writeU32LE(view, pos + 18, item.dataBytes.length);
    writeU32LE(view, pos + 22, item.dataBytes.length);
    writeU16LE(view, pos + 26, item.nameBytes.length);
    writeU16LE(view, pos + 28, 0);
    pos += 30;
    out.set(item.nameBytes, pos);
    pos += item.nameBytes.length;
    out.set(item.dataBytes, pos);
    pos += item.dataBytes.length;
  }

  const centralDirOffset = pos;

  for (let i = 0; i < prepared.length; i += 1) {
    const item = prepared[i];
    // Central directory header (PK\x01\x02)
    writeU32LE(view, pos, 0x02014b50);
    writeU16LE(view, pos + 4, 20);
    writeU16LE(view, pos + 6, 20);
    writeU16LE(view, pos + 8, 0x0800);
    writeU16LE(view, pos + 10, 0);
    writeU16LE(view, pos + 12, dosTime);
    writeU16LE(view, pos + 14, dosDate);
    writeU32LE(view, pos + 16, item.crc);
    writeU32LE(view, pos + 20, item.dataBytes.length);
    writeU32LE(view, pos + 24, item.dataBytes.length);
    writeU16LE(view, pos + 28, item.nameBytes.length);
    writeU16LE(view, pos + 30, 0);
    writeU16LE(view, pos + 32, 0);
    writeU16LE(view, pos + 34, 0);
    writeU16LE(view, pos + 36, 0);
    writeU32LE(view, pos + 38, 0);
    writeU32LE(view, pos + 42, item.localOffset);
    pos += 46;
    out.set(item.nameBytes, pos);
    pos += item.nameBytes.length;
  }

  // End of central directory record (PK\x05\x06)
  writeU32LE(view, pos, 0x06054b50);
  writeU16LE(view, pos + 4, 0);
  writeU16LE(view, pos + 6, 0);
  writeU16LE(view, pos + 8, prepared.length);
  writeU16LE(view, pos + 10, prepared.length);
  writeU32LE(view, pos + 12, centralTotal);
  writeU32LE(view, pos + 16, centralDirOffset);
  writeU16LE(view, pos + 20, 0);

  return out;
}

function normalizeCellSpec(rawCell) {
  if (rawCell && typeof rawCell === 'object' && !Array.isArray(rawCell) && ('v' in rawCell || 't' in rawCell)) {
    const kind = String(rawCell.t || '');
    if (kind === 'num' || kind === 'qty') {
      const n = Number(rawCell.v);
      return { kind, value: Number.isFinite(n) ? n : 0 };
    }
    if (kind === 'pct') {
      return { kind: 'str', value: `%${rawCell.v ?? 0}` };
    }
    return { kind: 'str', value: String(rawCell.v ?? '') };
  }
  if (typeof rawCell === 'number' && Number.isFinite(rawCell)) {
    return { kind: 'num', value: rawCell };
  }
  if (typeof rawCell === 'boolean') {
    return { kind: 'str', value: rawCell ? 'Evet' : 'Hayır' };
  }
  return { kind: 'str', value: String(rawCell ?? '') };
}

function normalizeSheetModel(rawSheet, index, usedNames) {
  const sh = rawSheet && typeof rawSheet === 'object' ? rawSheet : {};
  const safeName = sanitizeSheetName(sh.excelName || sh.name || `Sayfa_${index + 1}`, index, usedNames);
  const rawRows = Array.isArray(sh.rows) ? sh.rows : [];
  let headers = Array.isArray(sh.headers) ? sh.headers.map((h) => String(h ?? '')) : [];

  if (headers.length === 0 && rawRows.length > 0) {
    const first = rawRows[0];
    if (first && typeof first === 'object' && !Array.isArray(first) && !Array.isArray(first.cells)) {
      headers = Object.keys(first);
    }
  }

  const normalizedRows = [];
  for (let r = 0; r < rawRows.length; r += 1) {
    const row = rawRows[r];
    if (row && typeof row === 'object' && Array.isArray(row.cells)) {
      normalizedRows.push(row.cells.map(normalizeCellSpec));
    } else if (Array.isArray(row)) {
      normalizedRows.push(row.map(normalizeCellSpec));
    } else if (row && typeof row === 'object') {
      const cols = headers.length > 0 ? headers : Object.keys(row);
      normalizedRows.push(cols.map((k) => normalizeCellSpec(row[k])));
    }
  }

  const footer = Array.isArray(sh.footer) && sh.footer.length > 0
    ? sh.footer.map(normalizeCellSpec)
    : null;

  return { name: safeName, headers, rows: normalizedRows, footer };
}

function buildStylesXml() {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<numFmts count="2">',
    '<numFmt numFmtId="164" formatCode="#,##0.00"/>',
    '<numFmt numFmtId="165" formatCode="#,##0.####"/>',
    '</numFmts>',
    '<fonts count="3">',
    '<font><sz val="10"/><color rgb="FF111827"/><name val="Calibri"/></font>',
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="10"/><color rgb="FF065F46"/><name val="Calibri"/></font>',
    '</fonts>',
    '<fills count="4">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF059669"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>',
    '</fills>',
    '<borders count="3">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FFD1D5DB"/></bottom><diagonal/></border>',
    '<border><left/><right/><top style="thin"><color rgb="FF10B981"/></top><bottom style="double"><color rgb="FF059669"/></bottom><diagonal/></border>',
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="6">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
    '<xf numFmtId="164" fontId="2" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
    '</cellXfs>',
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>'
  ].join('');
}

export function buildWorkbookBytes(sheets, meta = {}) {
  const inputSheets = Array.isArray(sheets) && sheets.length > 0
    ? sheets
    : [{ name: 'Ozet', headers: ['Bilgi'], rows: [['Kayit yok']] }];

  const sharedStrings = [];
  const sharedMap = new Map();
  let sharedRefCount = 0;

  function internString(text) {
    const clean = String(text ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '');
    sharedRefCount += 1;
    let idx = sharedMap.get(clean);
    if (idx === undefined) {
      idx = sharedStrings.length;
      sharedStrings.push(clean);
      sharedMap.set(clean, idx);
    }
    return idx;
  }

  const usedNames = new Set();
  const models = inputSheets.map((sh, i) => normalizeSheetModel(sh, i, usedNames));
  const zipEntries = [];

  for (let sIdx = 0; sIdx < models.length; sIdx += 1) {
    const sheet = models[sIdx];
    const colWidths = [];
    const trackWidth = (cIdx, valLen) => {
      const cur = colWidths[cIdx] || 10;
      const clamped = Math.max(10, Math.min(44, valLen + 4));
      if (clamped > cur) colWidths[cIdx] = clamped;
    };

    const rowXmlParts = [];
    let rowNum = 1;

    if (sheet.headers.length > 0) {
      const cellsXml = [];
      for (let c = 0; c < sheet.headers.length; c += 1) {
        const ref = `${colIndexToLetters(c)}${rowNum}`;
        const strIdx = internString(sheet.headers[c]);
        trackWidth(c, sheet.headers[c].length + 2);
        cellsXml.push(`<c r="${ref}" t="s" s="1"><v>${strIdx}</v></c>`);
      }
      rowXmlParts.push(`<row r="${rowNum}" ht="22" customHeight="1">${cellsXml.join('')}</row>`);
      rowNum += 1;
    }

    for (let r = 0; r < sheet.rows.length; r += 1) {
      const rowCells = sheet.rows[r];
      const cellsXml = [];
      for (let c = 0; c < rowCells.length; c += 1) {
        const cell = rowCells[c];
        const ref = `${colIndexToLetters(c)}${rowNum}`;
        if (cell.kind === 'num' || cell.kind === 'qty') {
          const styleId = cell.kind === 'qty' ? 4 : 3;
          const numStr = String(cell.value);
          trackWidth(c, numStr.length + 3);
          cellsXml.push(`<c r="${ref}" s="${styleId}"><v>${numStr}</v></c>`);
        } else {
          const strIdx = internString(cell.value);
          trackWidth(c, cell.value.length);
          cellsXml.push(`<c r="${ref}" t="s" s="0"><v>${strIdx}</v></c>`);
        }
      }
      rowXmlParts.push(`<row r="${rowNum}">${cellsXml.join('')}</row>`);
      rowNum += 1;
    }

    if (sheet.footer && sheet.footer.length > 0) {
      const cellsXml = [];
      for (let c = 0; c < sheet.footer.length; c += 1) {
        const cell = sheet.footer[c];
        const ref = `${colIndexToLetters(c)}${rowNum}`;
        if (cell.kind === 'num' || cell.kind === 'qty') {
          const numStr = String(cell.value);
          trackWidth(c, numStr.length + 3);
          cellsXml.push(`<c r="${ref}" s="5"><v>${numStr}</v></c>`);
        } else {
          const strIdx = internString(cell.value);
          trackWidth(c, cell.value.length + 2);
          cellsXml.push(`<c r="${ref}" t="s" s="2"><v>${strIdx}</v></c>`);
        }
      }
      rowXmlParts.push(`<row r="${rowNum}" ht="21" customHeight="1">${cellsXml.join('')}</row>`);
    }

    const colsXml = colWidths.length > 0
      ? `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';

    const wsXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
      colsXml,
      `<sheetData>${rowXmlParts.join('')}</sheetData>`,
      '</worksheet>'
    ].join('');

    zipEntries.push({
      name: `xl/worksheets/sheet${sIdx + 1}.xml`,
      data: utf8ToBytes(wsXml)
    });
  }

  const contentTypeOverrides = models.map(
    (_m, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>',
    contentTypeOverrides,
    '</Types>'
  ].join('');

  const rootRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '</Relationships>'
  ].join('');

  const sheetsListXml = models.map(
    (m, i) => `<sheet name="${xmlEscape(m.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
  ).join('');

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<sheets>${sheetsListXml}</sheets>`,
    '</workbook>'
  ].join('');

  const wbRelParts = models.map(
    (_m, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
  );
  wbRelParts.push(
    `<Relationship Id="rId${models.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
  );
  wbRelParts.push(
    `<Relationship Id="rId${models.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`
  );
  const workbookRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    wbRelParts.join(''),
    '</Relationships>'
  ].join('');

  const sstItemsXml = sharedStrings.map((str) => {
    const escaped = xmlEscape(str);
    const needsPreserve = /^\s|\s$|\n/.test(str);
    return needsPreserve
      ? `<si><t xml:space="preserve">${escaped}</t></si>`
      : `<si><t>${escaped}</t></si>`;
  }).join('');

  const sharedStringsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedRefCount}" uniqueCount="${sharedStrings.length}">`,
    sstItemsXml,
    '</sst>'
  ].join('');

  const allEntries = [
    { name: '[Content_Types].xml', data: utf8ToBytes(contentTypesXml) },
    { name: '_rels/.rels', data: utf8ToBytes(rootRelsXml) },
    { name: 'xl/workbook.xml', data: utf8ToBytes(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: utf8ToBytes(workbookRelsXml) },
    { name: 'xl/styles.xml', data: utf8ToBytes(buildStylesXml()) },
    { name: 'xl/sharedStrings.xml', data: utf8ToBytes(sharedStringsXml) },
    ...zipEntries
  ];

  const createdAt = meta && meta.createdAt instanceof Date ? meta.createdAt : new Date();
  return buildZipStore(allEntries, createdAt);
}

export function buildWorkbookBlob(sheets, meta = {}) {
  const bytes = buildWorkbookBytes(sheets, meta);
  if (typeof Blob === 'function') {
    return new Blob([bytes], { type: XLSX_MIME });
  }
  return { bytes, type: XLSX_MIME, size: bytes.length };
}

export function verifyXlsxMagic(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : (input instanceof ArrayBuffer ? new Uint8Array(input) : null);
  if (!bytes || bytes.length < 22) return false;
  // Must start with PKZIP Local File Header PK\x03\x04
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    return false;
  }
  // Must contain End of Central Directory PK\x05\x06 near the end
  const searchStart = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= searchStart; i -= 1) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      return true;
    }
  }
  return false;
}
