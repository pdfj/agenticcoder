'use strict';

/**
 * Small, dependency-free Markdown -> HTML renderer with fenced code blocks,
 * inline formatting, lists, tables, blockquotes and headings, plus a light
 * generic syntax highlighter. Kept intentionally compact and self-contained
 * so the renderer needs zero third-party libraries (and no CSP exceptions).
 *
 * Exposed as window.MD.render(markdownString) -> htmlString.
 */
(function () {
  function escapeHtml(s) {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const KEYWORDS = new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
    'switch', 'case', 'break', 'continue', 'new', 'class', 'extends', 'super', 'this',
    'import', 'export', 'from', 'default', 'async', 'await', 'try', 'catch', 'finally',
    'throw', 'typeof', 'instanceof', 'in', 'of', 'delete', 'void', 'yield', 'static',
    'def', 'elif', 'lambda', 'pass', 'with', 'as', 'None', 'True', 'False', 'and',
    'or', 'not', 'is', 'print', 'self', 'public', 'private', 'protected', 'struct',
    'enum', 'interface', 'type', 'implements', 'package', 'func', 'go', 'defer', 'nil',
    'fn', 'mut', 'match', 'impl', 'trait', 'use', 'pub', 'null', 'undefined', 'true', 'false'
  ]);

  function highlight(code) {
    let out = '';
    let i = 0;
    const n = code.length;
    while (i < n) {
      const ch = code[i];

      // line comments // or #
      if ((ch === '/' && code[i + 1] === '/') || ch === '#') {
        let j = i;
        while (j < n && code[j] !== '\n') j++;
        out += '<span class="tok-com">' + escapeHtml(code.slice(i, j)) + '</span>';
        i = j;
        continue;
      }
      // block comment /* */
      if (ch === '/' && code[i + 1] === '*') {
        let j = i + 2;
        while (j < n && !(code[j] === '*' && code[j + 1] === '/')) j++;
        j = Math.min(n, j + 2);
        out += '<span class="tok-com">' + escapeHtml(code.slice(i, j)) + '</span>';
        i = j;
        continue;
      }
      // strings
      if (ch === '"' || ch === "'" || ch === '`') {
        const quote = ch;
        let j = i + 1;
        while (j < n && code[j] !== quote) {
          if (code[j] === '\\') j++;
          j++;
        }
        j = Math.min(n, j + 1);
        out += '<span class="tok-str">' + escapeHtml(code.slice(i, j)) + '</span>';
        i = j;
        continue;
      }
      // numbers
      if (/[0-9]/.test(ch) && !/[A-Za-z_]/.test(code[i - 1] || '')) {
        let j = i;
        while (j < n && /[0-9a-fA-FxX._]/.test(code[j])) j++;
        out += '<span class="tok-num">' + escapeHtml(code.slice(i, j)) + '</span>';
        i = j;
        continue;
      }
      // identifiers / keywords
      if (/[A-Za-z_$]/.test(ch)) {
        let j = i;
        while (j < n && /[A-Za-z0-9_$]/.test(code[j])) j++;
        const word = code.slice(i, j);
        if (KEYWORDS.has(word)) {
          out += '<span class="tok-kw">' + escapeHtml(word) + '</span>';
        } else if (code[j] === '(') {
          out += '<span class="tok-fn">' + escapeHtml(word) + '</span>';
        } else {
          out += escapeHtml(word);
        }
        i = j;
        continue;
      }
      out += escapeHtml(ch);
      i++;
    }
    return out;
  }

  // Non-printing sentinel used to shield inline code from later regex passes.
  const SENT = '\u0000';

  function inline(text) {
    const codes = [];
    text = text.replace(/`([^`]+)`/g, (_m, c) => {
      codes.push('<code class="inline">' + escapeHtml(c) + '</code>');
      return SENT + (codes.length - 1) + SENT;
    });

    text = escapeHtml(text);

    // links [text](url)
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, url) => {
      const safe = /^https?:\/\//i.test(url) ? url : '#';
      return '<a href="' + safe + '" data-external="' + safe + '">' + label + '</a>';
    });
    // bold + italic
    text = text.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    // restore inline code
    text = text.replace(new RegExp(SENT + '(\\d+)' + SENT, 'g'), (_m, idx) => codes[Number(idx)]);
    return text;
  }

  function render(md) {
    md = String(md == null ? '' : md).replace(/\r\n/g, '\n');
    const lines = md.split('\n');
    let html = '';
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // fenced code block
      const fence = line.match(/^```(\w+)?\s*$/);
      if (fence) {
        const lang = fence[1] || '';
        const buf = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          buf.push(lines[i]);
          i++;
        }
        i++; // skip closing fence
        const raw = buf.join('\n');
        html +=
          '<div class="codeblock"><div class="cb-head"><span>' +
          (lang ? escapeHtml(lang) : 'code') +
          '</span><button class="cb-copy" data-code="' +
          encodeURIComponent(raw) +
          '">Copy</button></div><pre><code>' +
          highlight(raw) +
          '</code></pre></div>';
        continue;
      }

      // headings
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        const level = h[1].length;
        html += '<h' + level + '>' + inline(h[2]) + '</h' + level + '>';
        i++;
        continue;
      }

      // horizontal rule
      if (/^(---|\*\*\*|___)\s*$/.test(line)) {
        html += '<hr />';
        i++;
        continue;
      }

      // blockquote
      if (/^>\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          buf.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        html += '<blockquote>' + inline(buf.join(' ')) + '</blockquote>';
        continue;
      }

      // table (header | --- | rows)
      if (
        line.includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]) &&
        lines[i + 1].includes('-')
      ) {
        const parseRow = (r) => r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
        const headers = parseRow(line);
        i += 2;
        let rows = '';
        while (i < lines.length && lines[i].includes('|')) {
          const cells = parseRow(lines[i]);
          rows += '<tr>' + cells.map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>';
          i++;
        }
        html +=
          '<table><thead><tr>' +
          headers.map((c) => '<th>' + inline(c) + '</th>').join('') +
          '</tr></thead><tbody>' +
          rows +
          '</tbody></table>';
        continue;
      }

      // unordered list
      if (/^\s*[-*+]\s+/.test(line)) {
        let out = '<ul>';
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          out += '<li>' + inline(lines[i].replace(/^\s*[-*+]\s+/, '')) + '</li>';
          i++;
        }
        html += out + '</ul>';
        continue;
      }

      // ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        let out = '<ol>';
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          out += '<li>' + inline(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>';
          i++;
        }
        html += out + '</ol>';
        continue;
      }

      // blank line
      if (line.trim() === '') {
        i++;
        continue;
      }

      // paragraph (gather consecutive non-special lines)
      const buf = [line];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^```/.test(lines[i]) &&
        !/^#{1,6}\s/.test(lines[i]) &&
        !/^\s*[-*+]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^>\s?/.test(lines[i])
      ) {
        buf.push(lines[i]);
        i++;
      }
      html += '<p>' + inline(buf.join('\n').replace(/\n/g, '<br />')) + '</p>';
    }

    return html;
  }

  window.MD = { render, escapeHtml };
})();
