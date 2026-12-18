export interface TextSegment {
  type: 'text' | 'link';
  value: string;
}

export interface EmbedInfo {
  originalUrl: string;
  embedUrl: string;
  kind: 'youtube' | 'vimeo' | 'drive' | 'web';
  label: string;
}

const URL_REGEX = /(https?:\/\/[^\s<>"']+)/gi;

function trimTrailingPunctuation(rawUrl: string): { clean: string; trailing: string } {
  let clean = rawUrl;
  let trailing = '';
  while (clean.length > 0 && /[.,!?;:)]$/.test(clean)) {
    const last = clean[clean.length - 1];
    // Keep ')' if balanced inside URL
    if (last === ')' && (clean.match(/\(/g)?.length ?? 0) >= (clean.match(/\)/g)?.length ?? 0)) {
      break;
    }
    trailing = last + trailing;
    clean = clean.slice(0, -1);
  }
  return { clean, trailing };
}

export function splitTextWithLinks(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  const regex = new RegExp(URL_REGEX.source, 'gi');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, start) });
    }
    const { clean, trailing } = trimTrailingPunctuation(match[0]);
    if (clean) {
      segments.push({ type: 'link', value: clean });
    }
    if (trailing) {
      segments.push({ type: 'text', value: trailing });
    }
    lastIndex = start + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return segments;
}

export function extractUniqueUrls(text: string): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const regex = new RegExp(URL_REGEX.source, 'gi');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const { clean } = trimTrailingPunctuation(match[0]);
    if (/^https?:\/\//i.test(clean)) {
      found.add(clean);
    }
  }
  return Array.from(found);
}

export function toEmbedInfo(url: string): EmbedInfo {
  const trimmed = url.trim();

  // YouTube (watch, youtu.be, shorts, live, embed)
  const ytMatch =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(
      trimmed
    );
  if (ytMatch) {
    return {
      originalUrl: trimmed,
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
      kind: 'youtube',
      label: 'YouTube Video',
    };
  }

  // Vimeo
  const vimeoMatch = /vimeo\.com\/(?:video\/)?(\d+)/.exec(trimmed);
  if (vimeoMatch) {
    return {
      originalUrl: trimmed,
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      kind: 'vimeo',
      label: 'Vimeo Video',
    };
  }

  // Google Drive file preview
  const driveMatch = /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/.exec(trimmed);
  if (driveMatch) {
    return {
      originalUrl: trimmed,
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      kind: 'drive',
      label: 'Google Drive Preview',
    };
  }

  // Google Docs/Slides/Sheets
  const gdocsMatch =
    /(docs\.google\.com\/(?:document|presentation|spreadsheets)\/d\/[A-Za-z0-9_-]+)/.exec(
      trimmed
    );
  if (gdocsMatch) {
    return {
      originalUrl: trimmed,
      embedUrl: `https://${gdocsMatch[1]}/preview`,
      kind: 'drive',
      label: 'Google Document',
    };
  }

  return {
    originalUrl: trimmed,
    embedUrl: trimmed,
    kind: 'web',
    label: 'Website Preview',
  };
}
