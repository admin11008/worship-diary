import {
  DEFAULT_CLASSIFICATIONS,
  type GoogleDriveConfig,
  type WorshipDiaryEntry,
} from '../types/diary';

const ENTRIES_KEY = 'worship_diary_entries_v1';
const CLASSIFICATIONS_KEY = 'worship_diary_classifications_v2';
const LEGACY_CLASSIFICATIONS_KEY = 'worship_diary_classifications_v1';
const DRIVE_CONFIG_KEY = 'worship_diary_drive_config_v1';

export function loadEntries(): WorshipDiaryEntry[] {
  try {
    const raw = localStorage.getItem(ENTRIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WorshipDiaryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEntries(entries: WorshipDiaryEntry[]): void {
  localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
}

export function loadClassifications(): string[] {
  try {
    localStorage.removeItem(LEGACY_CLASSIFICATIONS_KEY);
    const raw = localStorage.getItem(CLASSIFICATIONS_KEY);
    if (!raw) return DEFAULT_CLASSIFICATIONS;
    const parsed = JSON.parse(raw) as string[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_CLASSIFICATIONS;
    }
    return parsed;
  } catch {
    return DEFAULT_CLASSIFICATIONS;
  }
}

export function saveClassifications(list: string[]): void {
  localStorage.setItem(CLASSIFICATIONS_KEY, JSON.stringify(list));
}

export function loadDriveConfig(): GoogleDriveConfig {
  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';
  try {
    const raw = localStorage.getItem(DRIVE_CONFIG_KEY);
    if (!raw) {
      return {
        clientId: envClientId,
        folderName: 'Worship Diary',
      };
    }
    const parsed = JSON.parse(raw) as Partial<GoogleDriveConfig>;
    return {
      clientId: parsed.clientId ?? envClientId,
      folderName: parsed.folderName || 'Worship Diary',
      folderId: parsed.folderId,
    };
  } catch {
    return {
      clientId: envClientId,
      folderName: 'Worship Diary',
    };
  }
}

export function saveDriveConfig(config: GoogleDriveConfig): void {
  localStorage.setItem(DRIVE_CONFIG_KEY, JSON.stringify(config));
}
