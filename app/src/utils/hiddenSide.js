import api from '../api/client';

export async function loadHiddenSide() {
  const { data } = await api.get('/hidden-side/progress');
  return data;
}

export async function checkInHiddenSide() {
  const { data } = await api.post('/hidden-side/visit');
  return data;
}
