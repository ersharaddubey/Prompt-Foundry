import api from '../api/client';

export const DAY = 86400000;
export const PENALTY = 5;
export const MILESTONES = [10, 25, 50, 100];

function apiError(e, fallback) {
  const msg =
    e?.response?.data?.message ||
    (e?.response?.status === 404
      ? 'Server update pending (404). Redeploy API, then try again.'
      : null) ||
    e?.message ||
    fallback;
  const err = new Error(msg);
  err.status = e?.response?.status;
  err.response = e?.response;
  throw err;
}

export async function loadProgress() {
  try {
    const { data } = await api.get('/blue-tick/progress');
    return data;
  } catch (e) {
    apiError(e, 'Could not load progress');
  }
}

// A dropped connection can lose the reply after the server has already saved.
// So on a network error, ask the server what happened before trying again.
async function saveDoor(path, body, alreadySaved, fallback) {
  for (let attempt = 1; ; attempt++) {
    try {
      const { data } = await api.post(path, body);
      return data;
    } catch (e) {
      if (e.response) apiError(e, fallback);
      await new Promise((r) => setTimeout(r, 2000));
      const now = await api.get('/blue-tick/progress').then((r) => r.data).catch(() => null);
      if (now && alreadySaved(now)) return now;
      if (!now || attempt >= 2) {
        // Shown in the alert, so a screenshot tells us which request failed and why.
        e.message = `${e.message} (${e.code || 'no code'}, ${path})`;
        apiError(e, fallback);
      }
    }
  }
}

export async function shareRecover(platform) {
  try {
    const { data } = await api.post('/blue-tick/share-recover', { platform });
    return data;
  } catch (e) {
    apiError(e, 'Could not recover');
  }
}

export async function claimDailyBonus() {
  try {
    const { data } = await api.post('/blue-tick/bonus');
    return data;
  } catch (e) {
    apiError(e, 'Could not claim bonus');
  }
}

export async function createTeam(name) {
  try {
    const { data } = await api.post('/blue-tick/team/create', { name });
    return data;
  } catch (e) {
    apiError(e, 'Could not create team');
  }
}

export async function joinTeam(code) {
  return requestJoinTeam(code);
}

export async function leaveTeam() {
  try {
    const { data } = await api.post('/blue-tick/team/leave');
    return data;
  } catch (e) {
    apiError(e, 'Could not leave team');
  }
}

export async function resetChallenge() {
  try {
    const { data } = await api.post('/blue-tick/reset');
    return data;
  } catch (e) {
    apiError(e, 'Could not reset challenge');
  }
}

export async function requestJoinTeam(code) {
  try {
    const { data } = await api.post('/blue-tick/team/join', { code });
    return data;
  } catch (e) {
    apiError(e, 'Could not request join');
  }
}

export async function discoverTeams() {
  try {
    const { data } = await api.get('/blue-tick/team/discover');
    return data;
  } catch (e) {
    apiError(e, 'Could not load squads');
  }
}

export async function requestJoinTeamById(teamId) {
  try {
    const { data } = await api.post('/blue-tick/team/join', { teamId });
    return data;
  } catch (e) {
    apiError(e, 'Could not request join');
  }
}

export async function approveJoin(userId) {
  try {
    const { data } = await api.post('/blue-tick/team/approve', { userId });
    return data;
  } catch (e) {
    apiError(e, 'Could not approve');
  }
}

export async function rejectJoin(userId) {
  try {
    const { data } = await api.post('/blue-tick/team/reject', { userId });
    return data;
  } catch (e) {
    apiError(e, 'Could not reject');
  }
}

export async function listMyTeams() {
  try {
    const { data } = await api.get('/blue-tick/team/list');
    return data;
  } catch (e) {
    apiError(e, 'Could not load teams');
  }
}

export async function setActiveTeam(teamId) {
  try {
    const { data } = await api.post('/blue-tick/team/set-active', { teamId });
    return data;
  } catch (e) {
    apiError(e, 'Could not set active team');
  }
}

export async function removeTeamMember(userId) {
  try {
    const { data } = await api.post('/blue-tick/team/remove-member', { userId });
    return data;
  } catch (e) {
    apiError(e, 'Could not remove member');
  }
}

export async function transferAdmin(userId) {
  try {
    const { data } = await api.post('/blue-tick/team/transfer-admin', { userId });
    return data;
  } catch (e) {
    apiError(e, 'Could not transfer admin');
  }
}

export async function recordMatchPlayed() {
  try {
    const { data } = await api.post('/blue-tick/match-played');
    return data;
  } catch (e) {
    apiError(e, 'Could not record match');
  }
}

export async function loadThemeProgress() {
  try {
    const { data } = await api.get('/blue-tick/themes');
    return data;
  } catch (e) {
    apiError(e, 'Could not load themes');
  }
}

export function milestoneLabel(n) {
  if (n === 10) return '10 team matches · +1h ad-free';
  if (n === 25) return '25 team matches · +2h ad-free';
  if (n === 50) return '50 team matches · +6h ad-free';
  if (n === 100) return '100 team matches · badge + 24h ad-free';
  return `Milestone ${n}`;
}

export const reportGroupActivity = (type, detail) => api.post('/blue-tick/team/activity', { type, detail }).catch(() => {});
