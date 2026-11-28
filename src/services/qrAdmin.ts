// src/services/qrAdmin.ts — admin-side calls for approving course reps.
// Every function re-checks admins/{uid} on the server (firebase-functions/src/qrReps.ts).
import { getFunctions, httpsCallable } from 'firebase/functions';
import app from './firebase';
import type { RepStatus } from './qrAttendance';

const fns = getFunctions(app, 'europe-west2'); // QR_REGION in firebase-functions/src/qrCommon.ts

export interface QrRepRow {
  uid: string;
  name: string;
  email: string | null;
  department: string;
  note: string;
  status: RepStatus;
  requestedAt: number | null;
  decidedAt: number | null;
}

const listFn = httpsCallable<void, { pending: QrRepRow[]; approved: QrRepRow[] }>(fns, 'adminListQrReps');
const setFn = httpsCallable<
  { uid?: string; query?: string; status: 'approved' | 'rejected' | 'revoked' },
  { uid: string; email: string | null; status: RepStatus }
>(fns, 'adminSetQrRep');

export const listQrReps = async () => (await listFn()).data;
export const setQrRep = async (
  target: { uid?: string; query?: string },
  status: 'approved' | 'rejected' | 'revoked',
) => (await setFn({ ...target, status })).data;
