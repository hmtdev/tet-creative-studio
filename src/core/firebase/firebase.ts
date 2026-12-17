import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from 'virtual:firebase-config';

const REQUIRED_FIREBASE_FIELDS: Array<[keyof typeof firebaseConfig, string]> = [
  ['apiKey', 'VITE_FIREBASE_API_KEY'],
  ['authDomain', 'VITE_FIREBASE_AUTH_DOMAIN'],
  ['projectId', 'VITE_FIREBASE_PROJECT_ID'],
  ['storageBucket', 'VITE_FIREBASE_STORAGE_BUCKET'],
  ['messagingSenderId', 'VITE_FIREBASE_MESSAGING_SENDER_ID'],
  ['appId', 'VITE_FIREBASE_APP_ID'],
  ['firestoreDatabaseId', 'VITE_FIREBASE_DATABASE_ID'],
];

const missingFirebaseVars = REQUIRED_FIREBASE_FIELDS
  .filter(([field]) => !firebaseConfig[field]?.trim())
  .map(([, envName]) => envName);

if (missingFirebaseVars.length > 0) {
  const detail = `Thiếu biến cấu hình Firebase lúc build: ${missingFirebaseVars.join(', ')}.`;
  console.error(detail);
  if (typeof document !== 'undefined') {
    const root = document.getElementById('root');
    if (root) {
      root.replaceChildren();
      const wrap = document.createElement('div');
      wrap.className = 'flex min-h-screen items-center justify-center bg-[#FFF9F0] p-6 text-[#252525]';
      const card = document.createElement('div');
      card.className = 'w-full max-w-lg rounded-2xl border border-[#EAE0D2] bg-white p-6 space-y-3';
      const title = document.createElement('h1');
      title.className = 'text-lg font-semibold text-[#9F1D25]';
      title.textContent = 'Chưa có cấu hình Firebase cho bản build này';
      const body = document.createElement('p');
      body.className = 'text-sm leading-relaxed text-[#665E57]';
      body.textContent =
        'Hãy thêm các biến môi trường sau vào Vercel (Environment Variables) hoặc AI Studio (Settings > Secrets), rồi bấm Redeploy để build lại:';
      const list = document.createElement('ul');
      list.className = 'space-y-1 rounded-xl bg-[#FFF9F0] p-3 font-mono text-xs text-[#252525]';
      for (const name of missingFirebaseVars) {
        const li = document.createElement('li');
        li.textContent = name;
        list.appendChild(li);
      }
      card.append(title, body, list);
      wrap.appendChild(card);
      root.appendChild(wrap);
    }
  }
  throw new Error(detail);
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = 'huynhtoan30@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return '';
}

export function isPermissionDeniedError(error: unknown): boolean {
  const code = getFirebaseErrorCode(error);
  if (code === 'permission-denied' || code === 'already-exists') return true;
  if (error instanceof Error && error.message.toLowerCase().includes('insufficient permissions')) {
    return true;
  }
  return false;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
