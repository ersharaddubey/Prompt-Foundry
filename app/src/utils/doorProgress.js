import api from '../api/client';

export const DAY = 86400000;
export const PENALTY = 5;
export const MILESTONES = [10, 25, 50, 100];

export async function loadProgress() {
  const { data } = await api.get('/blue-tick/progress');
  return data;
}

export async function openNextDoor() {
  const { data } = await api.post('/blue-tick/open');
  return data;
}

export async function completeDoor(_userId, day) {
  const { data } = await api.post('/blue-tick/complete', { day });
  return data;
}

export async function selectThemeColor(color) {
  const { data } = await api.patch('/blue-tick/theme', { color });
  return data;
}

export async function shareRecover(platform) {
  const { data } = await api.post('/blue-tick/share-recover', { platform });
  return data;
}

export async function claimDailyBonus() {
  const { data } = await api.post('/blue-tick/bonus');
  return data;
}

export async function createTeam(name) {
  const { data } = await api.post('/blue-tick/team/create', { name });
  return data;
}

export async function joinTeam(code) {
  const { data } = await api.post('/blue-tick/team/join', { code });
  return data;
}

export async function leaveTeam() {
  const { data } = await api.post('/blue-tick/team/leave');
  return data;
}

export function milestoneLabel(n) {
  if (n === 10) return 'First 10 doors · +1h ad-free';
  if (n === 25) return 'Quarter way · +2h ad-free';
  if (n === 50) return 'Halfway · +6h ad-free';
  if (n === 100) return 'Blue tick unlocked · +24h ad-free';
  return `Milestone ${n}`;
}
