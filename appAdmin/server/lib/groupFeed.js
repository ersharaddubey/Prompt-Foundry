import Notification from '../models/Notification.js';

// Group activity as inbox messages (no push). Never throws.
export async function postToGroup(team, body, ref) {
  try {
    const docs = (team.members || []).map((m) => ({
      userId: m.user,
      title: team.name,
      body,
      data: { screen: 'team-hub', kind: 'group', ...(ref && { ref }) },
    }));
    if (ref && await Notification.exists({ 'data.ref': ref })) return;
    if (docs.length) await Notification.insertMany(docs, { ordered: false });
  } catch (e) {
    console.error('group message failed:', e.message);
  }
}
