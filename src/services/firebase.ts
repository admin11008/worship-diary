import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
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
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { WorshipDiaryEntry } from '../types/diary';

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
  db = getFirestore(app);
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
  entry: WorshipDiaryEntry
): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'users', uid, 'diaryEntries', entry.id), entry, {
    merge: true,
  });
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
