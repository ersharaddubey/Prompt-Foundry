import api from '../api/client';

export const DAY = 86400000;
export const PENALTY = 5;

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
