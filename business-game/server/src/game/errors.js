// A rule or request error that is safe to show to the player.
export const fail = (message, status = 409) => Object.assign(new Error(message), { status });
