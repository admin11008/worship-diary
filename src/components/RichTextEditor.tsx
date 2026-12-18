import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowRight,
  Baseline,
  Bold,
  CaseSensitive,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  MoveRight,
  Plus,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Unlink,
} from 'lucide-react';
import { plainTextToHtml, sanitizeRichHtml } from '../utils/richText';

interface RichTextEditorProps {
  initialHtml: string;
  placeholder?: string;
  onChange: (html: string) => void;
}

type PopoverKind = 'none' | 'font' | 'color' | 'highlight' | 'arrows' | 'link';

interface ToolbarPos {
  x: number;
  y: number;
  below: boolean;
}

const SIZE_STEPS = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48];

const TEXT_COLORS = [
  '#1f1b16',
  '#5d554b',
  '#7a4b25',
  '#b91c1c',
  '#ea580c',
  '#ca8a04',
  '#15803d',
  '#0f766e',
  '#1d4ed8',
  '#6d28d9',
  '#be185d',
  '#ffffff',
];

const HIGHLIGHT_COLORS = [
  '#fef08a',
  '#fde68a',
  '#fed7aa',
  '#fecaca',
  '#fbcfe8',
  '#e9d5ff',
  '#bfdbfe',
  '#a7f3d0',
  '#d9f99d',
  '#e5e7eb',
];

const FONT_OPTIONS = [
  { label: 'Default', stack: "'Plus Jakarta Sans', sans-serif" },
  { label: 'Serif', stack: 'Georgia, serif' },
  { label: 'Elegant', stack: "Fraunces, Georgia, serif" },
  { label: 'Typewriter', stack: "'Courier New', monospace" },
  { label: 'Handwriting', stack: "'Comic Sans MS', cursive" },
];

const ARROW_SYMBOLS = ['\u2192', '\u279C', '\u27A4', '\u21D2', '\u2794', '\u25BA', '\u2194', '\u2713'];

export function RichTextEditor({
  initialHtml,
  placeholder,
  onChange,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);

  const [pos, setPos] = useState<ToolbarPos | null>(null);
  const [popover, setPopover] = useState<PopoverKind>('none');
  const [linkUrl, setLinkUrl] = useState('');

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialHtml;
    }
  }, [initialHtml]);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const text = (el.textContent || '').trim();
    const html = el.innerHTML;
    if (
      !text &&
      !el.querySelector('li, img, hr') &&
      (html === '' || html === '<br>' || html === '<div><br></div>')
    ) {
      if (html !== '') el.innerHTML = '';
      onChange('');
      return;
    }
    onChange(html);
  }, [onChange]);

  const updateToolbar = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    if (toolbarRef.current?.contains(document.activeElement)) return;

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setPos(null);
      setPopover('none');
      return;
    }

    const range = sel.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) {
      setPos(null);
      setPopover('none');
      return;
    }

    savedRangeRef.current = range.cloneRange();

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const half = Math.min(205, window.innerWidth / 2 - 8);
    const centerX = rect.left + rect.width / 2;
    const x = Math.min(Math.max(centerX, half + 8), window.innerWidth - half - 8);

    const placeAbove = !isCoarse && rect.top > 150;
    setPos(
      placeAbove
        ? { x, y: window.innerHeight - rect.top + 8, below: false }
        : { x, y: rect.bottom + 12, below: true }
    );
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', updateToolbar);
    window.addEventListener('scroll', updateToolbar, true);
    window.addEventListener('resize', updateToolbar);
    return () => {
      document.removeEventListener('selectionchange', updateToolbar);
      window.removeEventListener('scroll', updateToolbar, true);
      window.removeEventListener('resize', updateToolbar);
    };
  }, [updateToolbar]);

  const restoreSelection = () => {
    const editor = editorRef.current;
    const range = savedRangeRef.current;
    if (!editor || !range) return;
    editor.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
  };

  const run = (fn: () => void, css = false) => {
    restoreSelection();
    document.execCommand('styleWithCSS', false, css ? 'true' : 'false');
    fn();
    emitChange();
  };

  const cmd = (name: string, value?: string, css = false) =>
    run(() => {
      document.execCommand(name, false, value);
    }, css);

  const findClosest = (selector: string): HTMLElement | null => {
    const sel = window.getSelection();
    const node = sel?.anchorNode ?? null;
    if (!node) return null;
    const el =
      node.nodeType === Node.ELEMENT_NODE
        ? (node as Element)
        : node.parentElement;
    const found = el?.closest(selector) ?? null;
    return found && editorRef.current?.contains(found)
      ? (found as HTMLElement)
      : null;
  };

  const togglePopover = (kind: PopoverKind) => {
    setPopover((prev) => (prev === kind ? 'none' : kind));
    if (kind === 'link') {
      const anchor = findClosest('a');
      setLinkUrl(anchor?.getAttribute('href') || '');
    }
  };

  const changeSize = (direction: 1 | -1) =>
    run(() => {
      const sel = window.getSelection();
      const node = sel?.anchorNode ?? null;
      const el =
        node && node.nodeType === Node.ELEMENT_NODE
          ? (node as Element)
          : node?.parentElement ?? null;
      const current = el ? parseFloat(getComputedStyle(el).fontSize) : 16;

      let next = current;
      if (direction > 0) {
        next = SIZE_STEPS.find((s) => s > current + 0.5) ?? SIZE_STEPS[SIZE_STEPS.length - 1];
      } else {
        next =
          [...SIZE_STEPS].reverse().find((s) => s < current - 0.5) ?? SIZE_STEPS[0];
      }

      document.execCommand('fontSize', false, '7');
      const editor = editorRef.current;
      if (!editor) return;

      const created: HTMLElement[] = [];
      editor.querySelectorAll('font[size="7"]').forEach((font) => {
        const span = document.createElement('span');
        span.style.fontSize = `${next}px`;
        while (font.firstChild) span.appendChild(font.firstChild);
        span.querySelectorAll<HTMLElement>('[style*="font-size"]').forEach((inner) => {
          inner.style.removeProperty('font-size');
        });
        font.replaceWith(span);
        created.push(span);
      });

      if (created.length > 0 && sel) {
        const range = document.createRange();
        range.setStartBefore(created[0]);
        range.setEndAfter(created[created.length - 1]);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    });

  const toggleBullets = () =>
    run(() => {
      const ul = findClosest('ul');
      if (ul?.classList.contains('arrow-list')) {
        ul.removeAttribute('class');
        return;
      }
      document.execCommand('insertUnorderedList');
    });

  const toggleArrowList = () =>
    run(() => {
      const ul = findClosest('ul');
      if (ul) {
        if (ul.classList.contains('arrow-list')) {
          document.execCommand('insertUnorderedList');
        } else {
          ul.classList.add('arrow-list');
        }
        return;
      }
      document.execCommand('insertUnorderedList');
      findClosest('ul')?.classList.add('arrow-list');
    });

  const insertArrow = (symbol: string) => {
    run(() => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        sel.getRangeAt(0).collapse(true);
      }
      document.execCommand('insertText', false, `${symbol} `);
    });
    setPopover('none');
  };

  const applyLink = () => {
    let url = linkUrl.trim();
    if (!url) return;
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
      url = `https://${url}`;
    }
    cmd('createLink', url);
    setPopover('none');
  };

  const removeLink = () => {
    cmd('unlink');
    setPopover('none');
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    if (html) {
      document.execCommand('insertHTML', false, sanitizeRichHtml(html));
    } else if (text) {
      document.execCommand('insertHTML', false, plainTextToHtml(text));
    }
    emitChange();
  };

  const toolbar = pos ? (
    <div
      ref={toolbarRef}
      className="rt-toolbar"
      style={{
        left: pos.x,
        ...(pos.below ? { top: pos.y } : { bottom: pos.y }),
      }}
      onMouseDown={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest('input')) e.preventDefault();
      }}
    >
      <div className="rt-row">
        <button type="button" className="rt-btn" title="Bold" onClick={() => cmd('bold')}>
          <Bold size={15} />
        </button>
        <button type="button" className="rt-btn" title="Italic" onClick={() => cmd('italic')}>
          <Italic size={15} />
        </button>
        <button type="button" className="rt-btn" title="Underline" onClick={() => cmd('underline')}>
          <Underline size={15} />
        </button>
        <button type="button" className="rt-btn" title="Strikethrough" onClick={() => cmd('strikeThrough')}>
          <Strikethrough size={15} />
        </button>
        <span className="rt-sep" />
        <button type="button" className="rt-btn" title="Decrease size" onClick={() => changeSize(-1)}>
          <Minus size={12} />A
        </button>
        <button type="button" className="rt-btn" title="Increase size" onClick={() => changeSize(1)}>
          <Plus size={12} />A
        </button>
        <span className="rt-sep" />
        <button
          type="button"
          className={`rt-btn ${popover === 'font' ? 'rt-btn--active' : ''}`}
          title="Font style"
          onClick={() => togglePopover('font')}
        >
          <CaseSensitive size={17} />
        </button>
        <button
          type="button"
          className={`rt-btn ${popover === 'color' ? 'rt-btn--active' : ''}`}
          title="Font color"
          onClick={() => togglePopover('color')}
        >
          <Baseline size={16} />
        </button>
        <button
          type="button"
          className={`rt-btn ${popover === 'highlight' ? 'rt-btn--active' : ''}`}
          title="Highlight color"
          onClick={() => togglePopover('highlight')}
        >
          <Highlighter size={15} />
        </button>
        <span className="rt-sep" />
        <button type="button" className="rt-btn" title="Bullets" onClick={toggleBullets}>
          <List size={16} />
        </button>
        <button type="button" className="rt-btn" title="Numbering" onClick={() => cmd('insertOrderedList')}>
          <ListOrdered size={16} />
        </button>
        <button type="button" className="rt-btn" title="Arrow list" onClick={toggleArrowList}>
          <MoveRight size={16} />
        </button>
        <button
          type="button"
          className={`rt-btn ${popover === 'arrows' ? 'rt-btn--active' : ''}`}
          title="Insert arrow"
          onClick={() => togglePopover('arrows')}
        >
          <ArrowRight size={16} />
        </button>
        <span className="rt-sep" />
        <button type="button" className="rt-btn" title="Align left" onClick={() => cmd('justifyLeft', undefined, true)}>
          <AlignLeft size={15} />
        </button>
        <button type="button" className="rt-btn" title="Align center" onClick={() => cmd('justifyCenter', undefined, true)}>
          <AlignCenter size={15} />
        </button>
        <button type="button" className="rt-btn" title="Align right" onClick={() => cmd('justifyRight', undefined, true)}>
          <AlignRight size={15} />
        </button>
        <span className="rt-sep" />
        <button
          type="button"
          className={`rt-btn ${popover === 'link' ? 'rt-btn--active' : ''}`}
          title="Link"
          onClick={() => togglePopover('link')}
        >
          <Link2 size={15} />
        </button>
        <button type="button" className="rt-btn" title="Clear formatting" onClick={() => cmd('removeFormat')}>
          <RemoveFormatting size={15} />
        </button>
      </div>

      {popover === 'font' && (
        <div className="rt-popover rt-popover--list">
          {FONT_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              type="button"
              className="rt-font-option"
              style={{ fontFamily: opt.stack }}
              onClick={() => {
                cmd('fontName', opt.stack, true);
                setPopover('none');
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {popover === 'color' && (
        <div className="rt-popover">
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className="rt-swatch"
              style={{ background: c }}
              title={c}
              onClick={() => {
                cmd('foreColor', c, true);
                setPopover('none');
              }}
            />
          ))}
          <label className="rt-custom-color" title="Custom color">
            <input
              type="color"
              defaultValue="#7a4b25"
              onChange={(e) => cmd('foreColor', e.target.value, true)}
            />
            Custom
          </label>
        </div>
      )}

      {popover === 'highlight' && (
        <div className="rt-popover">
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className="rt-swatch"
              style={{ background: c }}
              title={c}
              onClick={() => {
                cmd('hiliteColor', c, true);
                setPopover('none');
              }}
            />
          ))}
          <button
            type="button"
            className="rt-font-option"
            onClick={() => {
              cmd('hiliteColor', 'transparent', true);
              setPopover('none');
            }}
          >
            None
          </button>
          <label className="rt-custom-color" title="Custom highlight">
            <input
              type="color"
              defaultValue="#fef08a"
              onChange={(e) => cmd('hiliteColor', e.target.value, true)}
            />
            Custom
          </label>
        </div>
      )}

      {popover === 'arrows' && (
        <div className="rt-popover">
          {ARROW_SYMBOLS.map((s) => (
            <button
              key={s}
              type="button"
              className="rt-arrow-option"
              onClick={() => insertArrow(s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {popover === 'link' && (
        <div className="rt-popover">
          <input
            type="url"
            className="rt-link-input"
            placeholder="Paste link (https://...)"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
            autoFocus
          />
          <button type="button" className="btn-primary btn-xs" onClick={applyLink}>
            Apply
          </button>
          <button type="button" className="rt-btn" title="Remove link" onClick={removeLink}>
            <Unlink size={15} />
          </button>
        </div>
      )}
    </div>
  ) : null;

  return (
    <>
      <div
        ref={editorRef}
        className="rich-editor"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder || ''}
        onInput={emitChange}
        onPaste={handlePaste}
      />
      {toolbar && createPortal(toolbar, document.body)}
    </>
  );
}
