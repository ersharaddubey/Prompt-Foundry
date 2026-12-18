import api from '../api/client';

export async function loadToday() {
  const { data } = await api.get('/daily-game/today');
  return data;
}

export async function submitAnswers(answers) {
  const { data } = await api.post('/daily-game/submit', { answers });
  return data;
}

export async function loadLeaderboard(tab = 'today') {
  const { data } = await api.get('/daily-game/leaderboard', { params: { tab } });
  return data;
}
