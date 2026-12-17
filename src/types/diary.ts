export interface DriveUploadedFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  webViewLink: string;
  webContentLink?: string;
  uploadedAt: string;
  driveFolderId?: string;
}

export interface WorshipDiaryEntry {
  id: string;
  writer: string;
  presider: string;
  overseer: string;
  classification: string;
  date: string; // YYYY-MM-DD
  preparationSongs: [string, string, string, string];
  standingSong: string;
  standingPrayer: string;
  thanksSong: string;
  thanksPrayer: string;
  choirSong: string;
  manager: string;
  membersList: string;
  sermonTitle: string;
  sermonContent: string;
  sermonFiles: DriveUploadedFile[];
  closingSong: string;
  closingPrayer: string;
  announcement: string;
  createdAt: string;
  updatedAt: string;
  createdTs?: unknown;
  deletedAt?: string;
  driveDocId?: string;
  ownerUid?: string;
  ownerEmail?: string;
  ownerName?: string;
}

export interface WorshipPost {
  id: string;
  title: string;
  content: string;
  imageUrl: string;
  embedUrls?: string[];
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  visible: boolean;
  driveDocId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  lastActiveAt: string;
}

export interface BlockedUserRecord {
  uid: string;
  email: string;
  displayName: string;
  blockedAt: string;
}

export interface SharedEntryRecord {
  id: string;
  entryId: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  recipientEmail: string;
  sharedAt: string;
  entry: WorshipDiaryEntry;
}

export interface SharedLinkRecord {
  id: string;
  entryId: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  sharedAt: string;
  entry: WorshipDiaryEntry;
}

export interface GoogleDriveConfig {
  clientId: string;
  folderName: string;
  folderId?: string;
}

export interface UploadTaskState {
  tempId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  bytesUploaded: number;
  progress: number; // 0 to 100
  speedBps: number;
  status: 'queued' | 'uploading' | 'paused' | 'completed' | 'error' | 'cancelled';
  errorMessage?: string;
  result?: DriveUploadedFile;
}

export const DEFAULT_CLASSIFICATIONS = [
  'Sunday Morning Worship',
  'Sunday Evening Worship',
  'Wednesday Service',
  'Friday Prayer Meeting',
  'Fasting Prayer',
  'Youth Fellowship',
  'Special Meeting',
];

export function createEmptyEntry(): WorshipDiaryEntry {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const now = today.toISOString();

  return {
    id: crypto.randomUUID(),
    writer: '',
    presider: '',
    overseer: '',
    classification: DEFAULT_CLASSIFICATIONS[0],
    date: `${yyyy}-${mm}-${dd}`,
    preparationSongs: ['', '', '', ''],
    standingSong: '',
    standingPrayer: '',
    thanksSong: '',
    thanksPrayer: '',
    choirSong: '',
    manager: '',
    membersList: '',
    sermonTitle: '',
    sermonContent: '',
    sermonFiles: [],
    closingSong: '',
    closingPrayer: '',
    announcement: '',
    createdAt: now,
    updatedAt: now,
  };
}
