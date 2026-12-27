// Builds the attendance register as an Excel file, laid out like the paper sheet.
import { isWorking } from './pay.mjs';

const xml = v => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const col = n => { let s = ''; for (; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const short = t => { const [h, m] = t.split(':'); return `${h % 12 || 12}:${m}`; };

// What goes in the In and Out boxes for one person on one day.
export function boxes(r) {
  if (!r?.status) return [r?.in ? short(r.in) : '', r?.out ? short(r.out) : ''];
  if (r.status === 'A') return ['A', ''];
  if (r.status === 'O') return ['O', ''];
  const h = r.status === 'H' ? 'H' : '';
  if (isWorking(r.status) && !r.in && !r.out) return [h || 'P', ''];
  return [r.in ? short(r.in) : '', [r.out ? short(r.out) : '', h].filter(Boolean).join(' ')];
}

// Cell looks, in the order used by styles.xml below.
const S = { title: 1, head: 2, group: 3, num: 4, name: 5, box: 6, away: 7, note: 8 };

/* groups: [{ name, people: [{ name, days: { 'YYYY-MM-DD': record } }] }] */
export function registerFile({ title, dates, groups }) {
  const last = 2 + dates.length * 2, rows = [], merges = [];
  const oneMonth = dates[0].slice(0, 7) === dates.at(-1).slice(0, 7);
  const add = (height, cells) => {
    const n = rows.length + 1;
    rows.push(`<row r="${n}" ht="${height}" customHeight="1">${cells.map(([v, s], i) => {
      const ref = col(i + 1) + n;
      return v === '' ? `<c r="${ref}" s="${s}"/>` : typeof v === 'number' ? `<c r="${ref}" s="${s}"><v>${v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    }).join('')}</row>`);
    return n;
  };
  const pairs = n => dates.forEach((_, i) => merges.push(`${col(3 + i * 2)}${n}:${col(4 + i * 2)}${n}`));

  add(24, [[title, S.title]]);
  const label = d => oneMonth ? Number(d.slice(8)) : `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  pairs(add(20, [['S.No.', S.head], ['Name Of Person', S.head], ...dates.flatMap(d => [[label(d), S.head], ['', S.head]])]));
  add(30, [['', S.head], ['', S.head], ...dates.flatMap(() => [['In Time', S.head], ['Out Time', S.head]])]);
  merges.push('A2:A3', 'B2:B3');
  for (const g of groups) {
    add(18, [['', S.group], [g.name.toUpperCase(), S.group], ...dates.flatMap(() => [['', S.group], ['', S.group]])]);
    g.people.forEach((p, i) => add(18, [[i + 1, S.num], [p.name, S.name], ...dates.flatMap(d => boxes(p.days[d]).map(v => [v, v === 'A' || v === 'O' ? S.away : S.box]))]));
  }
  const rem = add(44, [['', S.group], ['REMARKS', S.group], ...dates.flatMap(() => [['', S.box], ['', S.box]])]);
  pairs(rem);
  add(18, [['A absent, P present, O off, H half day. Blank means not marked.', S.note]]);

  // Seven days to a printed page, with names and headings repeated on each page.
  const breaks = []; for (let i = 7; i < dates.length; i += 7) breaks.push(2 + i * 2);
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const sheet = `${H}<worksheet xmlns="${NS}"><dimension ref="A1:${col(last)}${rows.length}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="2" ySplit="3" topLeftCell="C4" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="6.5" customWidth="1"/><col min="2" max="2" width="25" customWidth="1"/><col min="3" max="${last}" width="8.5" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells><pageMargins left="0.3" right="0.3" top="0.35" bottom="0.35" header="0.2" footer="0.2"/><pageSetup paperSize="9" scale="78" orientation="landscape"/>${breaks.length ? `<colBreaks count="${breaks.length}" manualBreakCount="${breaks.length}">${breaks.map(b => `<brk id="${b}" max="1048575" man="1"/>`).join('')}</colBreaks>` : ''}</worksheet>`;
  const font = (b, sz, extra = '') => `<font>${b ? '<b/>' : ''}${extra}<sz val="${sz}"/><name val="Arial"/></font>`;
  const xf = (f, fill, border, h, wrap) => `<xf numFmtId="0" fontId="${f}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="center"${wrap ? ' wrapText="1"' : ''}/></xf>`;
  const side = n => `<${n} style="thin"><color rgb="FF7F7F7F"/></${n}>`;
  const styles = `${H}<styleSheet xmlns="${NS}"><fonts count="4">${font(0, 10)}${font(1, 14)}${font(1, 10)}${font(0, 9)}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFBFBFBF"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFEFEF"/></patternFill></fill></fills><borders count="2"><border/><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">${xf(0, 0, 0, 'general')}${xf(1, 0, 0, 'left')}${xf(2, 2, 1, 'center', 1)}${xf(2, 2, 1, 'left')}${xf(0, 0, 1, 'center')}${xf(0, 0, 1, 'left')}${xf(0, 0, 1, 'center')}${xf(2, 3, 1, 'center')}${xf(3, 0, 0, 'left')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PR = 'http://schemas.openxmlformats.org/package/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip({
    '[Content_Types].xml': `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CT}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/></Types>`,
    '_rels/.rels': `${H}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${H}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets><sheet name="Attendance" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">Attendance!$A:$B,Attendance!$1:$3</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${H}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': sheet,
  });
}

// An .xlsx is a zip of XML files. Stored without compression, which Excel accepts.
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const head = (sig, fields) => { const size = fields.reduce((n, [w]) => n + w, 4), v = new DataView(new ArrayBuffer(size)); v.setUint32(0, sig, true); let o = 4; for (const [w, x] of fields) { w === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += w; } return new Uint8Array(v.buffer); };
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), b = enc.encode(text), c = crc(b), common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, c], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
    const h = head(0x04034b50, common);
    parts.push(h, n, b);
    dir.push(head(0x02014b50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += h.length + n.length + b.length;
  }
  const size = dir.reduce((n, x) => n + x.length, 0), count = Object.keys(files).length;
  return new Blob([...parts, ...dir, head(0x06054b50, [[2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at], [2, 0]])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
