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
  sourceLinkId?: string;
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
  '1st Week (Third Day)',
  '1st Week (Sabbath Morning)',
  '1st Week (Sabbath Afternoon)',
  '1st Week (Sabbath Evening)',
  '2nd Week (Third Day)',
  '2nd Week (Sabbath Morning)',
  '2nd Week (Sabbath Afternoon)',
  '2nd Week (Sabbath Evening)',
  '3rd Week (Third Day)',
  '3rd Week (Sabbath Morning)',
  '3rd Week (Sabbath Afternoon)',
  '3rd Week (Sabbath Evening)',
  '4th Week (Third Day)',
  '4th Week (Sabbath Morning)',
  '4th Week (Sabbath Afternoon)',
  '4th Week (Sabbath Evening)',
  '5th Week (Third Day)',
  '5th Week (Sabbath Morning)',
  '5th Week (Sabbath Afternoon)',
  '5th Week (Sabbath Evening)',
  'Passover',
  '2nd Passover',
  'Feast of Unleavened Bread (Morning)',
  'Feast of Unleavened Bread (Afternoon)',
  'Resurrection Day (Morning)',
  'Resurrection Day (Afternoon)',
  'Ascension Day (Morning)',
  'Ascension Day (Afternoon)',
  'Day of Pentecost (Morning)',
  'Day of Pentecost (Afternoon)',
  'Feast of Trumpets (Morning)',
  'Feast of Trumpets (Afternoon)',
  'Day of Atonement (Morning)',
  'Day of Atonement (Afternoon)',
  'Feast of Tabernacles (Morning)',
  'Feast of Tabernacles (Afternoon)',
  'Last Day of the Feast (Morning)',
  'Last Day of the Feast (Afternoon)',
  'Ascension Day of Father Ahnsahnghong (Morning)',
  'Ascension Day of Father Ahnsahnghong (Afternoon)',
  'Birthday of Father Ahnsahnghong (Morning)',
  'Birthday of Father Ahnsahnghong (Afternoon)',
  'Birthday of Heavenly Mother (Morning)',
  'Birthday of Heavenly Mother (Afternoon)',
  "Heavenly Parents' Day",
  'Special Worship',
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
