// Allowed built-in cartoon avatars. Keep in sync with app/src/constants/avatars.js
export const AVATAR_IDS = ['cat','dog','fox','panda','monkey','lion','tiger','frog','koala','rabbit','bear','unicorn','penguin','robot','alien','ghost','owl','octopus','dino','chick'];
export const isValidAvatar = (value) => typeof value === 'string' && value.startsWith('cartoon:') && AVATAR_IDS.includes(value.slice(8));
