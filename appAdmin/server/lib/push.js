import { Expo } from 'expo-server-sdk';
import User from '../models/User.js';
import DevicePushToken from '../models/DevicePushToken.js';
import Notification from '../models/Notification.js';

const expo = new Expo();

/**
 * Saare users aur registered devices ke valid Expo push tokens collect karta hai.
 */
export async function getAllPushTokens() {
  const tokens = new Set();

  // Existing logged-in user tokens.
  const users = await User.find({
    pushTokens: { $exists: true, $not: { $size: 0 } },
  }).select('pushTokens');

  for (const user of users) {
    for (const token of user.pushTokens || []) {
      if (Expo.isExpoPushToken(token)) {
        tokens.add(token);
      }
    }
  }

  // Anonymous + logged-in device tokens.
  const deviceTokens = await DevicePushToken.find({
    active: true,
  }).select('token');

  for (const device of deviceTokens) {
    if (Expo.isExpoPushToken(device.token)) {
      tokens.add(device.token);
    }
  }

  return Array.from(tokens);
}

/**
 * Expo push notifications bhejta hai.
 * @returns { sentCount, failedCount, error }
 */
export async function sendExpoPush(tokens, { title, body, data = {} }) {
  if (!tokens || tokens.length === 0) {
    return {
      sentCount: 0,
      failedCount: 0,
      error: 'No push tokens found',
    };
  }

  const validTokens = tokens.filter((token) => Expo.isExpoPushToken(token));

  if (validTokens.length === 0) {
    return {
      sentCount: 0,
      failedCount: 0,
      error: 'No valid Expo push tokens found',
    };
  }

  let sentCount = 0;
  let failedCount = 0;
  let error = null;

  /*
   * Send each token independently.
   *
   * This is intentional: tokens from different Expo projects cannot be
   * included in the same Expo push request.
   */
  for (const token of validTokens) {
    const message = {
      to: token,
      sound: 'default',
      title,
      body,
      data,
      priority: 'high',
      channelId: 'default',
    };

    try {
      const tickets = await expo.sendPushNotificationsAsync([message]);

      for (const ticket of tickets) {
        if (ticket.status === 'ok') {
          sentCount++;
        } else {
          failedCount++;

          const ticketError =
            ticket.message ||
            ticket.details?.error ||
            'Push failed';

          if (!error) {
            error = ticketError;
          }

          // Only a removed app/device disables a token; other errors (e.g. credentials) keep it.
          if (ticket.details?.error === 'DeviceNotRegistered') {
            try {
              await DevicePushToken.findOneAndUpdate(
                { token },
                {
                  $set: {
                    active: false,
                    lastSeenAt: new Date(),
                  },
                }
              );

              await User.updateMany(
                { pushTokens: token },
                { $pull: { pushTokens: token } }
              );
            } catch (cleanupError) {
              console.error('Failed to deactivate bad push token:', cleanupError);
            }
          }

          console.warn('Push ticket error:', {
            token,
            ticket,
          });
        }
      }
    } catch (e) {
      failedCount++;

      if (!error) {
        error = e.message;
      }

      console.error('sendExpoPush error:', {
        token,
        error: e.message,
      });
    }
  }

  return { sentCount, failedCount, error };
}

/**
 * Ek user ko push bhejta hai (uske saare devices par). Slow push service request ko
 * rok na de, isliye 2 second baad wait band kar deta hai. Kabhi throw nahi karta.
 */
export async function notifyUser(userId, { title, body, data = {} }) {
  if (!userId) return;
  // Inbox me save karo (push na mile tab bhi app ke Notifications tab me dikhe).
  try {
    await Notification.create({ userId, title, body, data });
  } catch (e) {
    console.error('notification save failed:', e.message);
  }
  try {
    const user = await User.findById(userId).select('pushTokens');
    const devices = await DevicePushToken.find({ userId, active: true }).select('token');
    const tokens = [...new Set([...(user?.pushTokens || []), ...devices.map((d) => d.token)])];
    if (!tokens.length) return;
    await Promise.race([
      sendExpoPush(tokens, { title, body, data }),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch (e) {
    console.error('notifyUser failed:', e.message);
  }
}

/**
 * Bahut saare tokens ko 100-100 ke chunk me bhejta hai (one-by-one se kaafi tez).
 * Kisi chunk ka request fail ho (jaise alag Expo project ke tokens) to us chunk ko
 * token-by-token bhejta hai. Kharab tokens (DeviceNotRegistered) band kar deta hai.
 */
export async function sendExpoPushBulk(tokens, { title, body, data = {} }) {
  const valid = [...new Set(tokens || [])].filter((t) => Expo.isExpoPushToken(t));
  if (!valid.length) return { sentCount: 0, failedCount: 0, error: 'No valid Expo push tokens found' };

  let sentCount = 0;
  let failedCount = 0;
  let error = null;
  const dead = [];

  for (let i = 0; i < valid.length; i += 100) {
    const chunk = valid.slice(i, i + 100);
    const messages = chunk.map((to) => ({ to, sound: 'default', title, body, data, priority: 'high', channelId: 'default' }));
    try {
      const tickets = await expo.sendPushNotificationsAsync(messages);
      tickets.forEach((ticket, idx) => {
        if (ticket.status === 'ok') {
          sentCount++;
        } else {
          failedCount++;
          if (!error) error = ticket.message || ticket.details?.error || 'Push failed';
          if (ticket.details?.error === 'DeviceNotRegistered') dead.push(chunk[idx]);
        }
      });
    } catch (e) {
      const r = await sendExpoPush(chunk, { title, body, data });
      sentCount += r.sentCount;
      failedCount += r.failedCount;
      if (!error && r.error) error = r.error;
    }
  }

  if (dead.length) {
    try {
      await DevicePushToken.updateMany({ token: { $in: dead } }, { $set: { active: false, lastSeenAt: new Date() } });
      await User.updateMany({ pushTokens: { $in: dead } }, { $pull: { pushTokens: { $in: dead } } });
    } catch (e) {
      console.error('Failed to deactivate dead push tokens:', e.message);
    }
  }
  return { sentCount, failedCount, error };
}
