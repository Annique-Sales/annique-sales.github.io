// Small A4 PDF writer for invoices, order sheets and price lists. iPhone home-screen apps ignore window.print().
// shortcut: Helvetica and Latin-1 only; other characters print as "?".
// rows: { left, cells: [[text, rightEdge]], size, bold, gap, rule, img (like logo) }. logo: { bytes: binary string, width, height } (JPEG).
function makePdf(rows, logo) {
  const W = 595, H = 842, M = 42;
  const plain = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/ | /g, ' ').replace(/[^\x20-\xff]/g, '?');
  const esc = s => plain(s).replace(/[\\()]/g, '\\$&');
  // exact Helvetica widths for what appears in right-aligned columns; others approximated
  const widths = { ' ': 278, '.': 278, ',': 278, '-': 333, R: 722, A: 667, P: 667, Q: 778, a: 556, i: 222, l: 222, t: 278, r: 333, m: 833, c: 500, e: 556, y: 500 };
  const width = (s, size) => [...plain(s)].reduce((t, c) => t + (widths[c] || 556), 0) * size / 1000;
  const pages = [], images = [];
  const BOX = 34; // picture square in points
  let out = '', y = H - M;
  const text = (s, x, size, bold) => out += `BT /F${bold ? 2 : 1} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${esc(s)}) Tj ET\n`;
  let logoHeight = 0;
  if (logo) {
    images.push(logo);
    const k = Math.min(180 / logo.width, 60 / logo.height);
    logoHeight = logo.height * k;
    out += `q ${(logo.width * k).toFixed(1)} 0 0 ${logoHeight.toFixed(1)} ${M} ${(y - logoHeight).toFixed(1)} cm /Im0 Do Q\n`;
    y -= logoHeight + 10;
  }
  for (const r of rows) {
    const size = r.size || 10;
    // wrap the left text so it stops before the first column
    const x = r.indent || r.img ? M + BOX + 8 : M;
    const room = (r.cells?.length ? r.cells[0][1] - 60 : W - M) - x, per = Math.max(10, Math.floor(room / (size * 0.52)));
    const lines = [];
    let line = '';
    for (const word of plain(r.left).split(' ')) {
      if (line && (line + ' ' + word).length > per) { lines.push(line); line = word; } else line = line ? line + ' ' + word : word;
    }
    lines.push(line);
    const tall = Math.max(lines.length * size * 1.3, r.indent || r.img ? BOX : 0);
    y -= (r.gap || 0) + size * 1.4;
    if (y - tall < M) { pages.push(out); out = ''; y = H - M - size; }
    const top = y;
    if (r.img) {
      const k = BOX / Math.max(r.img.width, r.img.height), n = images.push(r.img) - 1;
      out += `q ${(r.img.width * k).toFixed(1)} 0 0 ${(r.img.height * k).toFixed(1)} ${M} ${(top + size - r.img.height * k).toFixed(1)} cm /Im${n} Do Q\n`;
    }
    (r.cells || []).forEach(([s, right]) => text(s, right - width(s, size), size, r.bold));
    lines.forEach((l, i) => { if (i) y -= size * 1.3; text(l, x, size, r.bold); });
    if (r.indent || r.img) y = Math.min(y, top + size - BOX);
    if (r.rule) { y -= 5; out += `0.6 w ${M} ${y.toFixed(1)} m ${W - M} ${y.toFixed(1)} l S\n`; }
  }
  pages.push(out);

  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  const stream = (dict, data) => objects.push(`<< ${dict} /Length ${data.length} >>\nstream\n${data}\nendstream`);
  const refs = images.map((im, i) => `/Im${i} ${stream(`/Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, im.bytes)} 0 R`).join(' ');
  const kids = pages.map(content => {
    const c = stream('', content);
    return objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${refs ? ` /XObject << ${refs} >>` : ''} >> /Contents ${c} 0 R >>`);
  });
  objects[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  let pdf = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(pdf, c => c.charCodeAt(0) & 255);
}
if (typeof module !== 'undefined') module.exports = { makePdf };
