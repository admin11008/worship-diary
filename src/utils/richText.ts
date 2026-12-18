import { extractUniqueUrls, splitTextWithLinks } from './links';

/**
 * Rich text helpers for Post content.
 * Posts store either legacy plain text or sanitized HTML (same `content` string field).
 */

const RICH_TAG_REGEX =
  /<\/?(?:p|div|br|span|b|strong|i|em|u|s|strike|del|ul|ol|li|a|h2|h3|blockquote|font)(?:\s[^>]*)?\/?>/i;

const ALLOWED_TAGS = new Set([
  'P',
  'DIV',
  'BR',
  'SPAN',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'UL',
  'OL',
  'LI',
  'A',
  'H2',
  'H3',
  'BLOCKQUOTE',
]);

const DROP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
  'MATH',
  'FORM',
  'INPUT',
  'BUTTON',
  'TEXTAREA',
  'SELECT',
  'LINK',
  'META',
  'HEAD',
  'TITLE',
  'AUDIO',
  'VIDEO',
  'CANVAS',
]);

const FONT_TAG_SIZE_PX: Record<string, number> = {
  '1': 10,
  '2': 13,
  '3': 16,
  '4': 18,
  '5': 24,
  '6': 32,
  '7': 48,
};

const FONT_KEYWORD_PX: Record<string, number> = {
  'xx-small': 10,
  'x-small': 12,
  small: 13,
  medium: 16,
  large: 18,
  'x-large': 24,
  'xx-large': 32,
  'xxx-large': 48,
};

export function isRichHtml(content: string): boolean {
  return RICH_TAG_REGEX.test(content || '');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function plainTextToHtml(text: string): string {
  return escapeHtml(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n/g, '<br>');
}

function safeColor(value: string): string {
  const t = (value || '').trim();
  return /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.\s,%]+\)|[a-z]{3,20})$/i.test(t) ? t : '';
}

function safeFontSize(value: string): string {
  const t = (value || '').trim().toLowerCase();
  const px = /^(\d+(?:\.\d+)?)px$/.exec(t);
  if (px) {
    const n = Number(px[1]);
    return n >= 8 && n <= 72 ? `${n}px` : '';
  }
  const kw = FONT_KEYWORD_PX[t];
  return kw ? `${kw}px` : '';
}

function safeFontFamily(value: string): string {
  const t = (value || '').trim();
  return t.length > 0 && t.length <= 120 && /^[\w\s,'"-]+$/.test(t) ? t : '';
}

function filterStyle(el: HTMLElement): void {
  const parts: string[] = [];

  const color = safeColor(el.style.color);
  if (color) parts.push(`color: ${color}`);

  const bg = safeColor(el.style.backgroundColor);
  if (bg) parts.push(`background-color: ${bg}`);

  const size = safeFontSize(el.style.fontSize);
  if (size) parts.push(`font-size: ${size}`);

  const family = safeFontFamily(el.style.fontFamily);
  if (family) parts.push(`font-family: ${family}`);

  const align = el.style.textAlign;
  if (['left', 'center', 'right', 'justify'].includes(align)) {
    parts.push(`text-align: ${align}`);
  }

  const weight = el.style.fontWeight;
  if (weight === 'bold' || weight === '700' || weight === '600') {
    parts.push('font-weight: 700');
  }

  if (el.style.fontStyle === 'italic') {
    parts.push('font-style: italic');
  }

  const deco = el.style.textDecorationLine || el.style.textDecoration || '';
  const decoParts: string[] = [];
  if (/underline/i.test(deco)) decoParts.push('underline');
  if (/line-through/i.test(deco)) decoParts.push('line-through');
  if (decoParts.length > 0) {
    parts.push(`text-decoration: ${decoParts.join(' ')}`);
  }

  el.removeAttribute('style');
  if (parts.length > 0) {
    el.setAttribute('style', parts.join('; '));
  }
}

function unwrapElement(parent: Node, el: Element): void {
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

function cleanChildren(parent: Node, doc: Document): void {
  Array.from(parent.childNodes).forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) return;
    if (child.nodeType !== Node.ELEMENT_NODE) {
      parent.removeChild(child);
      return;
    }

    const el = child as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (DROP_TAGS.has(tag)) {
      parent.removeChild(el);
      return;
    }

    if (tag === 'FONT') {
      const span = doc.createElement('span');
      const colorAttr = el.getAttribute('color');
      const faceAttr = el.getAttribute('face');
      const sizeAttr = el.getAttribute('size');
      if (colorAttr) span.style.color = colorAttr;
      if (faceAttr) span.style.fontFamily = faceAttr;
      if (sizeAttr && FONT_TAG_SIZE_PX[sizeAttr]) {
        span.style.fontSize = `${FONT_TAG_SIZE_PX[sizeAttr]}px`;
      }
      while (el.firstChild) span.appendChild(el.firstChild);
      parent.replaceChild(span, el);
      cleanChildren(span, doc);
      filterStyle(span);
      return;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      cleanChildren(el, doc);
      unwrapElement(parent, el);
      return;
    }

    cleanChildren(el, doc);

    Array.from(el.attributes).forEach((attr) => {
      if (attr.name === 'style') return;
      if (tag === 'A' && attr.name === 'href') return;
      if (tag === 'UL' && attr.name === 'class') return;
      el.removeAttribute(attr.name);
    });

    if (tag === 'A') {
      const href = (el.getAttribute('href') || '').trim();
      if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) {
        el.setAttribute('href', href);
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      } else {
        unwrapElement(parent, el);
        return;
      }
    }

    if (tag === 'UL' && el.getAttribute('class') !== 'arrow-list') {
      el.removeAttribute('class');
    }

    if (el.hasAttribute('style')) {
      filterStyle(el);
    }
  });
}

export function sanitizeRichHtml(html: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  cleanChildren(doc.body, doc);
  return doc.body.innerHTML;
}

/** HTML (or legacy plain text) that the editor can load. */
export function contentToEditorHtml(content: string): string {
  if (!content) return '';
  return isRichHtml(content) ? sanitizeRichHtml(content) : plainTextToHtml(content);
}

/** Readable plain text of any post content (used for snippets, Drive docs, link detection). */
export function htmlToPlainText(content: string): string {
  if (!content) return '';
  if (!isRichHtml(content)) return content;

  const doc = new DOMParser().parseFromString(content, 'text/html');
  const BLOCK = new Set(['P', 'DIV', 'LI', 'H2', 'H3', 'BLOCKQUOTE']);
  let out = '';

  const walk = (node: Node): void => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        out += child.textContent || '';
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;

      const el = child as HTMLElement;
      const tag = el.tagName.toUpperCase();

      if (tag === 'BR') {
        out += '\n';
        return;
      }

      if (tag === 'UL' || tag === 'OL') {
        if (out && !out.endsWith('\n')) out += '\n';
        let index = 0;
        Array.from(el.children).forEach((li) => {
          index += 1;
          out +=
            tag === 'OL'
              ? `${index}. `
              : el.classList.contains('arrow-list')
              ? '\u27A4 '
              : '\u2022 ';
          walk(li);
          if (!out.endsWith('\n')) out += '\n';
        });
        return;
      }

      const isBlock = BLOCK.has(tag);
      if (isBlock && out && !out.endsWith('\n')) out += '\n';
      walk(el);
      if (isBlock && !out.endsWith('\n')) out += '\n';
    });
  };

  walk(doc.body);
  return out.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export function isRichContentEmpty(content: string): boolean {
  return htmlToPlainText(content).trim() === '';
}

/** Sanitized HTML ready to display. URLs typed as plain text are turned into clickable links. */
export function renderPostContentHtml(content: string): {
  html: string;
  rich: boolean;
} {
  const rich = isRichHtml(content || '');
  const source = rich ? sanitizeRichHtml(content) : escapeHtml(content || '');
  const doc = new DOMParser().parseFromString(source, 'text/html');

  const textNodes: Text[] = [];
  const collect = (node: Node): void => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        textNodes.push(child as Text);
      } else if (
        child.nodeType === Node.ELEMENT_NODE &&
        (child as Element).tagName.toUpperCase() !== 'A'
      ) {
        collect(child);
      }
    });
  };
  collect(doc.body);

  textNodes.forEach((textNode) => {
    const segments = splitTextWithLinks(textNode.data);
    if (!segments.some((s) => s.type === 'link')) return;
    const frag = doc.createDocumentFragment();
    segments.forEach((seg) => {
      if (seg.type === 'link') {
        const a = doc.createElement('a');
        a.setAttribute('href', seg.value);
        a.textContent = seg.value;
        frag.appendChild(a);
      } else {
        frag.appendChild(doc.createTextNode(seg.value));
      }
    });
    textNode.parentNode?.replaceChild(frag, textNode);
  });

  doc.body.querySelectorAll('a').forEach((a) => {
    a.setAttribute('class', 'post-content-link');
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  });

  return { html: doc.body.innerHTML, rich };
}

export function extractContentUrls(content: string): string[] {
  const found = new Set<string>(extractUniqueUrls(htmlToPlainText(content)));
  if (isRichHtml(content)) {
    const doc = new DOMParser().parseFromString(content, 'text/html');
    doc.querySelectorAll('a[href]').forEach((a) => {
      const href = (a.getAttribute('href') || '').trim();
      if (/^https?:\/\//i.test(href)) found.add(href);
    });
  }
  return Array.from(found);
}
