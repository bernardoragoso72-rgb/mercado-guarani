/* Mercado Guarani — leitura de planilhas no navegador (CSV, TXT, XLSX e "XLS" em HTML), sem bibliotecas externas.
   Uso: MGPlanilha.read(file) → Promise<{ rows: Array<Array<string|number>> }> */
(function () {
  'use strict';

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 16777216; }

  // ---------- ZIP (para .xlsx) ----------
  function unzip(buf) {
    var b = new Uint8Array(buf), eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) { if (u32(b, i) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('Arquivo Excel danificado ou em formato desconhecido.');
    var n = u16(b, eocd + 10), off = u32(b, eocd + 16), files = {};
    var dec = new TextDecoder('utf-8');
    for (var k = 0; k < n; k++) {
      if (u32(b, off) !== 0x02014b50) break;
      var method = u16(b, off + 10), csize = u32(b, off + 20), nlen = u16(b, off + 28), xlen = u16(b, off + 30), clen = u16(b, off + 32), lho = u32(b, off + 42);
      var name = dec.decode(b.subarray(off + 46, off + 46 + nlen));
      var start = lho + 30 + u16(b, lho + 26) + u16(b, lho + 28);
      files[name] = { method: method, data: b.subarray(start, start + csize) };
      off += 46 + nlen + xlen + clen;
    }
    return files;
  }
  function inflate(entry) {
    if (entry.method === 0) return Promise.resolve(new TextDecoder('utf-8').decode(entry.data));
    if (entry.method !== 8) return Promise.reject(new Error('Compressão do arquivo não suportada.'));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Este navegador é antigo para ler Excel. Atualize o navegador ou salve a planilha como CSV.'));
    var stream = new Blob([entry.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }
  function xml(s) { return new DOMParser().parseFromString(s, 'application/xml'); }
  function kids(el, name) { return Array.prototype.filter.call(el.childNodes, function (c) { return c.localName === name; }); }
  function all(el, name) { return Array.prototype.slice.call(el.getElementsByTagNameNS('*', name)); }
  function textOf(el) { return all(el, 't').map(function (t) { return t.textContent; }).join(''); }
  function colIndex(ref) {
    var m = /^([A-Z]+)/.exec(ref || ''), n = 0;
    if (!m) return -1;
    for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64);
    return n - 1;
  }
  function readXlsx(buf) {
    var files = unzip(buf);
    var get = function (p) { return files[p] ? inflate(files[p]) : Promise.resolve(null); };
    return Promise.all([get('xl/workbook.xml'), get('xl/_rels/workbook.xml.rels'), get('xl/sharedStrings.xml')]).then(function (r) {
      if (!r[0]) throw new Error('Não encontrei as planilhas dentro do arquivo Excel.');
      var wb = xml(r[0]), sheet = all(wb, 'sheet')[0], target = 'worksheets/sheet1.xml';
      if (sheet && r[1]) {
        var rid = sheet.getAttribute('r:id') || sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        all(xml(r[1]), 'Relationship').forEach(function (rel) { if (rel.getAttribute('Id') === rid) target = rel.getAttribute('Target'); });
      }
      var path = target.charAt(0) === '/' ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      var shared = r[2] ? all(xml(r[2]), 'si').map(textOf) : [];
      return get(path).then(function (s) {
        if (!s) throw new Error('Não encontrei a primeira aba da planilha.');
        var rows = [];
        all(xml(s), 'row').forEach(function (row) {
          var out = [], ri = Number(row.getAttribute('r')) - 1;
          kids(row, 'c').forEach(function (c, i) {
            var t = c.getAttribute('t'), v = kids(c, 'v')[0], val = '';
            if (t === 's') val = v ? (shared[Number(v.textContent)] || '') : '';
            else if (t === 'inlineStr') val = textOf(c);
            else if (t === 'b') val = v && v.textContent === '1' ? 'sim' : 'não';
            else if (t === 'str' || t === 'e') val = v ? v.textContent : '';
            else if (v) { var num = Number(v.textContent); val = isFinite(num) ? num : v.textContent; }
            var ci = colIndex(c.getAttribute('r'));
            out[ci < 0 ? i : ci] = val;
          });
          for (var k = 0; k < out.length; k++) if (out[k] === undefined) out[k] = '';
          if (ri >= 0 && !isNaN(ri)) rows[ri] = out; else rows.push(out);
        });
        return rows.filter(Boolean);
      });
    });
  }

  // ---------- CSV / TXT ----------
  function decodeText(buf) {
    var b = new Uint8Array(buf);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
    var s = new TextDecoder('utf-8').decode(b);
    if (s.indexOf('�') > -1) s = new TextDecoder('windows-1252').decode(b); // sistemas antigos salvam em ANSI
    return s.replace(/^﻿/, '');
  }
  function parseCsv(s) {
    var sample = s.split(/\r?\n/).slice(0, 15).join('\n'), best = ',', bestN = -1;
    [';', ',', '\t', '|'].forEach(function (d) { var n = sample.split(d).length; if (n > bestN) { best = d; bestN = n; } });
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (q) {
        if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
      } else if (ch === '"' && cell === '') q = true;
      else if (ch === best) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function parseHtml(s) {
    var doc = new DOMParser().parseFromString(s, 'text/html');
    return Array.prototype.map.call(doc.querySelectorAll('tr'), function (tr) {
      return Array.prototype.map.call(tr.querySelectorAll('th,td'), function (td) { return td.textContent.replace(/\s+/g, ' ').trim(); });
    });
  }

  function read(file) {
    return file.arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf.slice(0, 8));
      if (b[0] === 0x50 && b[1] === 0x4B) {
        if (/\.ods$/i.test(file.name)) throw new Error('Arquivo .ods não é aceito. Salve a planilha como .xlsx ou .csv.');
        return readXlsx(buf);
      }
      if (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0) {
        throw new Error('Este arquivo é do Excel antigo (.xls). Abra no Excel e use "Salvar como" → "Pasta de Trabalho do Excel (.xlsx)" ou "CSV", e envie de novo.');
      }
      var s = decodeText(buf);
      return /^\s*</.test(s) && /<t[rd][\s>]/i.test(s) ? parseHtml(s) : parseCsv(s);
    }).then(function (rows) {
      rows = rows.map(function (r) { return r.map(function (c) { return typeof c === 'string' ? c.trim() : c; }); })
        .filter(function (r) { return r.some(function (c) { return c !== '' && c != null; }); });
      if (!rows.length) throw new Error('Não encontrei nenhuma linha preenchida no arquivo.');
      return { rows: rows };
    });
  }

  window.MGPlanilha = { read: read, parseCsv: parseCsv };
})();
