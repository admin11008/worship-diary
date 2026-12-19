import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  BlockedUserRecord,
  SharedEntryRecord,
  SharedLinkRecord,
  UserProfile,
  WorshipDiaryEntry,
  WorshipPost,
} from '../types/diary';

export const ADMIN_EMAIL = 'admin11008@gmail.com';
export const ADMIN_UID = 'Dnerf5WbojRfxh05vrTRsfxdk7M2';
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function isEntryOlderThan7Days(entry: WorshipDiaryEntry): boolean {
  const raw = entry.createdAt || entry.updatedAt;
  if (!raw) return false;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return false;
  return Date.now() - parsed >= SEVEN_DAYS_MS;
}

export function isArchivedEntryExpired(entry: WorshipDiaryEntry): boolean {
  if (!entry.deletedAt) return false;
  const parsed = Date.parse(entry.deletedAt);
  if (Number.isNaN(parsed)) return false;
  return Date.now() - parsed >= THIRTY_DAYS_MS;
}

export function getArchiveDaysRemaining(entry: WorshipDiaryEntry): number {
  if (!entry.deletedAt) return 30;
  const parsed = Date.parse(entry.deletedAt);
  if (Number.isNaN(parsed)) return 30;
  const remainingMs = THIRTY_DAYS_MS - (Date.now() - parsed);
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export function isAdminUser(user: User | null): boolean {
  if (!user) return false;
  return (
    user.uid === ADMIN_UID ||
    (user.email || '').trim().toLowerCase() === ADMIN_EMAIL
  );
}

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) || '',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || '',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) || '',
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || '',
  messagingSenderId:
    (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || '',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined) || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  void setPersistence(auth, browserLocalPersistence).catch(() => undefined);
  db = initializeFirestore(app, { ignoreUndefinedProperties: true });
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export { auth, db };

export function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/requires-recent-login':
      return 'Please enter your current password or sign in again before changing your password.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Authentication settings.';
    default:
      return err instanceof Error ? err.message : 'Authentication request failed.';
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) throw new Error('Firebase Authentication is not configured yet.');
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  if (!auth) throw new Error('Firebase Authentication is not configured yet.');
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<User> {
  if (!auth) throw new Error('Firebase Authentication is not configured yet.');
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    await updateProfile(result.user, { displayName: name.trim() });
  }
  return result.user;
}

export async function resetUserPassword(email: string): Promise<void> {
  if (!auth) throw new Error('Firebase Authentication is not configured yet.');
  await sendPasswordResetEmail(auth, email.trim());
}

export async function updateUserDisplayName(user: User, displayName: string): Promise<void> {
  await updateProfile(user, { displayName: displayName.trim() });
}

export async function changeUserPassword(
  user: User,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (!user.email) {
    throw new Error('This account does not have an email address.');
  }
  const hasPasswordProvider = user.providerData.some(
    (p) => p.providerId === 'password'
  );
  if (hasPasswordProvider && currentPassword) {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
  }
  await updatePassword(user, newPassword);
}

export async function logoutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function saveDiaryEntryToCloud(
  uid: string,
  entry: WorshipDiaryEntry,
  ownerEmail?: string | null,
  ownerName?: string | null
): Promise<void> {
  if (!db) return;
  const payload: Record<string, unknown> = {
    ...entry,
    ownerUid: uid,
    ownerEmail: (ownerEmail || entry.ownerEmail || '').toLowerCase(),
    ownerName: ownerName || entry.ownerName || '',
  };
  if (!entry.createdTs) {
    payload.createdTs = serverTimestamp();
  }
  await setDoc(doc(db, 'users', uid, 'diaryEntries', entry.id), payload, {
    merge: true,
  });
}

export async function archiveDiaryEntryInCloud(
  uid: string,
  entry: WorshipDiaryEntry
): Promise<void> {
  if (!db) return;
  const targetUid = entry.ownerUid || uid;
  await setDoc(
    doc(db, 'users', targetUid, 'diaryEntries', entry.id),
    {
      ...entry,
      deletedAt: entry.deletedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function restoreDiaryEntryInCloud(
  uid: string,
  entry: WorshipDiaryEntry
): Promise<void> {
  if (!db) return;
  const targetUid = entry.ownerUid || uid;
  await setDoc(
    doc(db, 'users', targetUid, 'diaryEntries', entry.id),
    {
      deletedAt: '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function deleteDiaryEntryFromCloud(
  uid: string,
  entryId: string
): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'users', uid, 'diaryEntries', entryId));
}

export async function fetchDiaryEntriesFromCloud(
  uid: string
): Promise<WorshipDiaryEntry[]> {
  if (!db) return [];
  const snap = await getDocs(collection(db, 'users', uid, 'diaryEntries'));
  const items: WorshipDiaryEntry[] = [];
  snap.forEach((docSnap) => {
    items.push(docSnap.data() as WorshipDiaryEntry);
  });
  return items;
}

export async function upsertUserProfile(user: User): Promise<void> {
  if (!db) return;
  const profile: UserProfile = {
    uid: user.uid,
    email: (user.email || '').trim().toLowerCase(),
    displayName: user.displayName || '',
    photoURL: user.photoURL || '',
    lastActiveAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'userProfiles', user.uid), profile, { merge: true });
}

export async function fetchAllUserProfiles(): Promise<UserProfile[]> {
  if (!db) return [];
  const snap = await getDocs(collection(db, 'userProfiles'));
  const list: UserProfile[] = [];
  snap.forEach((docSnap) => {
    list.push(docSnap.data() as UserProfile);
  });
  return list.sort((a, b) =>
    (b.lastActiveAt || '').localeCompare(a.lastActiveAt || '')
  );
}

export async function fetchAllUsersDiaryEntries(): Promise<WorshipDiaryEntry[]> {
  if (!db) return [];
  const snap = await getDocs(collectionGroup(db, 'diaryEntries'));
  const items: WorshipDiaryEntry[] = [];
  snap.forEach((docSnap) => {
    const data = docSnap.data() as WorshipDiaryEntry;
    const parentUid = docSnap.ref.parent.parent?.id;
    items.push({
      ...data,
      ownerUid: data.ownerUid || parentUid || '',
    });
  });
  return items;
}

export function getShareLinkId(entryId: string, ownerUid: string): string {
  return `${entryId}-${ownerUid.slice(0, 8)}`;
}

export async function createOrUpdateShareLink(
  user: User,
  entry: WorshipDiaryEntry
): Promise<string> {
  if (!db) throw new Error('Sign in required to create a share link.');
  const ownerUid = isAdminUser(user) && entry.ownerUid ? entry.ownerUid : user.uid;
  const ownerEmail =
    isAdminUser(user) && entry.ownerEmail
      ? entry.ownerEmail.toLowerCase()
      : (user.email || '').toLowerCase();
  const ownerName =
    isAdminUser(user) && entry.ownerName
      ? entry.ownerName
      : user.displayName || user.email || 'Worship Member';
  const linkId = getShareLinkId(entry.id, ownerUid);
  const payload: SharedLinkRecord = {
    id: linkId,
    entryId: entry.id,
    ownerUid,
    ownerEmail,
    ownerName,
    sharedAt: new Date().toISOString(),
    entry: { ...entry, ownerUid, ownerEmail, ownerName },
  };
  await setDoc(doc(db, 'sharedLinks', linkId), payload);
  return linkId;
}

export async function fetchSharedLink(
  linkId: string
): Promise<SharedLinkRecord | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, 'sharedLinks', linkId));
  return snap.exists() ? (snap.data() as SharedLinkRecord) : null;
}

export function subscribeSharedLink(
  linkId: string,
  onData: (record: SharedLinkRecord | null) => void
): Unsubscribe {
  if (!db || !linkId) return () => undefined;
  return onSnapshot(
    doc(db, 'sharedLinks', linkId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as SharedLinkRecord) : null);
    },
    () => undefined
  );
}

export function subscribeSingleDiaryEntry(
  ownerUid: string,
  entryId: string,
  onData: (entry: WorshipDiaryEntry | null) => void
): Unsubscribe {
  if (!db || !ownerUid || !entryId) return () => undefined;
  return onSnapshot(
    doc(db, 'users', ownerUid, 'diaryEntries', entryId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as WorshipDiaryEntry;
      onData({ ...data, ownerUid: data.ownerUid || ownerUid });
    },
    () => undefined
  );
}

export async function addSharedLinkToMyShared(
  user: User,
  linkRecord: SharedLinkRecord
): Promise<string> {
  if (!db) throw new Error('Sign in required to add to Shared.');
  const email = (user.email || '').trim().toLowerCase();
  if (!email) throw new Error('Your account does not have a Gmail address.');

  const shareId = `${linkRecord.id}__${user.uid}`;
  const record: SharedEntryRecord = {
    id: shareId,
    entryId: linkRecord.entryId,
    ownerUid: linkRecord.ownerUid,
    ownerEmail: linkRecord.ownerEmail,
    ownerName: linkRecord.ownerName,
    recipientEmail: email,
    sharedAt: new Date().toISOString(),
    sourceLinkId: linkRecord.id,
    entry: linkRecord.entry,
  };
  await setDoc(doc(db, 'sharedEntries', shareId), record);
  return shareId;
}

export async function syncSharedCopiesForEntry(
  ownerUid: string,
  entry: WorshipDiaryEntry
): Promise<void> {
  if (!db || !ownerUid || !entry.id) return;
  const firestore = db;
  const cleanEntry: WorshipDiaryEntry = {
    ...entry,
    ownerUid,
    ownerEmail: (entry.ownerEmail || '').toLowerCase(),
  };

  // 1. Update existing sharedLinks doc (if this entry has been shared by link)
  const linkId = getShareLinkId(entry.id, ownerUid);
  try {
    const linkRef = doc(firestore, 'sharedLinks', linkId);
    const linkSnap = await getDoc(linkRef);
    if (linkSnap.exists()) {
      await setDoc(linkRef, { entry: cleanEntry }, { merge: true });
    }
  } catch {
    // Ignore if no link doc or permission issue
  }

  // 2. Update all existing sharedEntries docs for this owner + entryId (single-field query)
  try {
    const q = query(
      collection(firestore, 'sharedEntries'),
      where('ownerUid', '==', ownerUid)
    );
    const snap = await getDocs(q);
    const updates: Promise<void>[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as SharedEntryRecord;
      if (data.entryId === entry.id) {
        updates.push(
          setDoc(
            doc(firestore, 'sharedEntries', docSnap.id),
            {
              entry: cleanEntry,
              ownerName: cleanEntry.ownerName || data.ownerName,
              ownerEmail: cleanEntry.ownerEmail || data.ownerEmail,
            },
            { merge: true }
          )
        );
      }
    });
    if (updates.length > 0) {
      await Promise.all(updates);
    }
  } catch {
    // Ignore transient sync error
  }
}

export async function shareEntryWithEmails(
  user: User,
  entry: WorshipDiaryEntry,
  recipientEmails: string[]
): Promise<number> {
  if (!db) throw new Error('Sign in required to share via Gmail.');
  const firestore = db;
  const cleanEmails = Array.from(
    new Set(
      recipientEmails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@'))
    )
  );
  if (cleanEmails.length === 0) {
    throw new Error('Please enter at least one valid Gmail address.');
  }

  const ownerUid = isAdminUser(user) && entry.ownerUid ? entry.ownerUid : user.uid;
  const ownerEmail =
    isAdminUser(user) && entry.ownerEmail
      ? entry.ownerEmail.toLowerCase()
      : (user.email || '').toLowerCase();
  const ownerName =
    isAdminUser(user) && entry.ownerName
      ? entry.ownerName
      : user.displayName || user.email || 'Worship Member';
  const now = new Date().toISOString();

  await Promise.all(
    cleanEmails.map((recipientEmail) => {
      const emailKey = recipientEmail.replace(/[^a-z0-9]/g, '_');
      const shareId = `${getShareLinkId(entry.id, ownerUid)}__mail_${emailKey}`;
      const record: SharedEntryRecord = {
        id: shareId,
        entryId: entry.id,
        ownerUid,
        ownerEmail,
        ownerName,
        recipientEmail,
        sharedAt: now,
        entry: { ...entry, ownerUid, ownerEmail, ownerName },
      };
      return setDoc(doc(firestore, 'sharedEntries', shareId), record);
    })
  );

  return cleanEmails.length;
}

export async function fetchSharedWithMeEntries(
  email: string
): Promise<SharedEntryRecord[]> {
  if (!db || !email.trim()) return [];
  const q = query(
    collection(db, 'sharedEntries'),
    where('recipientEmail', '==', email.trim().toLowerCase())
  );
  const snap = await getDocs(q);
  const list: SharedEntryRecord[] = [];
  snap.forEach((docSnap) => {
    list.push(docSnap.data() as SharedEntryRecord);
  });
  return list.sort((a, b) => (b.sharedAt || '').localeCompare(a.sharedAt || ''));
}

export async function deleteSharedEntry(shareId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'sharedEntries', shareId));
}

export function subscribeUserDiaryEntries(
  uid: string,
  onData: (items: WorshipDiaryEntry[]) => void
): Unsubscribe {
  if (!db) return () => undefined;
  return onSnapshot(
    collection(db, 'users', uid, 'diaryEntries'),
    (snap) => {
      const items: WorshipDiaryEntry[] = [];
      snap.forEach((d) => items.push(d.data() as WorshipDiaryEntry));
      onData(items);
    },
    () => undefined
  );
}

export function subscribeSharedWithMeEntries(
  email: string,
  onData: (items: SharedEntryRecord[]) => void
): Unsubscribe {
  if (!db || !email.trim()) return () => undefined;
  const q = query(
    collection(db, 'sharedEntries'),
    where('recipientEmail', '==', email.trim().toLowerCase())
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SharedEntryRecord[] = [];
      snap.forEach((d) => items.push(d.data() as SharedEntryRecord));
      items.sort((a, b) => (b.sharedAt || '').localeCompare(a.sharedAt || ''));
      onData(items);
    },
    () => undefined
  );
}

export function subscribeAllUserProfiles(
  onData: (profiles: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return () => undefined;
  return onSnapshot(
    collection(db, 'userProfiles'),
    (snap) => {
      const list: UserProfile[] = [];
      snap.forEach((d) => list.push(d.data() as UserProfile));
      list.sort((a, b) => (b.lastActiveAt || '').localeCompare(a.lastActiveAt || ''));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllUsersDiaryEntries(
  onData: (items: WorshipDiaryEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return () => undefined;
  return onSnapshot(
    collectionGroup(db, 'diaryEntries'),
    (snap) => {
      const items: WorshipDiaryEntry[] = [];
      snap.forEach((d) => {
        const data = d.data() as WorshipDiaryEntry;
        const parentUid = d.ref.parent.parent?.id;
        items.push({ ...data, ownerUid: data.ownerUid || parentUid || '' });
      });
      onData(items);
    },
    (err) => onError?.(err)
  );
}

export function subscribePosts(
  isAdmin: boolean,
  onData: (posts: WorshipPost[]) => void
): Unsubscribe {
  if (!db) return () => undefined;
  const source = isAdmin
    ? collection(db, 'posts')
    : query(collection(db, 'posts'), where('visible', '==', true));

  return onSnapshot(
    source,
    (snap) => {
      const list: WorshipPost[] = [];
      snap.forEach((d) => list.push(d.data() as WorshipPost));
      onData(list);
    },
    () => undefined
  );
}

export async function savePostToCloud(post: WorshipPost): Promise<void> {
  if (!db) throw new Error('Database not initialized.');
  await setDoc(doc(db, 'posts', post.id), post, { merge: true });
}

export async function deletePostFromCloud(postId: string): Promise<void> {
  if (!db) throw new Error('Database not initialized.');
  await deleteDoc(doc(db, 'posts', postId));
}

export function subscribeBlockedStatus(
  uid: string,
  onBlocked: () => void
): Unsubscribe {
  if (!db || !uid) return () => undefined;
  return onSnapshot(
    doc(db, 'blockedUsers', uid),
    (snap) => {
      if (snap.exists()) {
        onBlocked();
      }
    },
    () => undefined
  );
}

export function subscribeBlockedUsers(
  onData: (list: BlockedUserRecord[]) => void
): Unsubscribe {
  if (!db) return () => undefined;
  return onSnapshot(
    collection(db, 'blockedUsers'),
    (snap) => {
      const list: BlockedUserRecord[] = [];
      snap.forEach((d) => list.push(d.data() as BlockedUserRecord));
      list.sort((a, b) => (b.blockedAt || '').localeCompare(a.blockedAt || ''));
      onData(list);
    },
    () => undefined
  );
}

export async function isUserBlocked(uid: string): Promise<boolean> {
  if (!db || !uid) return false;
  const snap = await getDoc(doc(db, 'blockedUsers', uid));
  return snap.exists();
}

export async function removeUserByAdmin(profile: UserProfile): Promise<void> {
  if (!db) throw new Error('Database not initialized.');
  if (profile.uid === ADMIN_UID || profile.email.toLowerCase() === ADMIN_EMAIL) {
    throw new Error('Admin account cannot be removed.');
  }

  // Only remove app access in Settings; keep userProfiles, diaryEntries, and Drive folders intact
  const blocked: BlockedUserRecord = {
    uid: profile.uid,
    email: (profile.email || '').toLowerCase(),
    displayName: profile.displayName || '',
    blockedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'blockedUsers', profile.uid), blocked);
}

export async function restoreBlockedUserByAdmin(uid: string): Promise<void> {
  if (!db) throw new Error('Database not initialized.');
  await deleteDoc(doc(db, 'blockedUsers', uid));
}

export function subscribeClassifications(
  onData: (items: string[] | null) => void
): Unsubscribe {
  if (!db) return () => undefined;
  return onSnapshot(
    doc(db, 'appConfig', 'worshipClassifications'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as { items?: unknown };
      if (Array.isArray(data.items)) {
        const cleaned = data.items
          .map((x) => (typeof x === 'string' ? x.trim() : ''))
          .filter(Boolean);
        onData(cleaned);
      } else {
        onData(null);
      }
    },
    () => undefined
  );
}

export async function saveClassificationsToCloud(items: string[]): Promise<void> {
  if (!db) throw new Error('Database not initialized.');
  const cleaned = Array.from(
    new Set(items.map((x) => x.trim()).filter(Boolean))
  );
  await setDoc(doc(db, 'appConfig', 'worshipClassifications'), {
    items: cleaned,
    updatedAt: new Date().toISOString(),
  });
}
