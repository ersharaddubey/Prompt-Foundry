// Built-in cartoon avatars. Nothing is uploaded or stored as an image: the profile only keeps the id ("cartoon:fox").
export const AVATARS = [
  { id: 'cat', emoji: '🐱', bg: '#FDE68A' }, { id: 'dog', emoji: '🐶', bg: '#FDBA74' },
  { id: 'fox', emoji: '🦊', bg: '#FCA5A5' }, { id: 'panda', emoji: '🐼', bg: '#E5E7EB' },
  { id: 'monkey', emoji: '🐵', bg: '#D6B48A' }, { id: 'lion', emoji: '🦁', bg: '#FCD34D' },
  { id: 'tiger', emoji: '🐯', bg: '#FDBA74' }, { id: 'frog', emoji: '🐸', bg: '#86EFAC' },
  { id: 'koala', emoji: '🐨', bg: '#CBD5E1' }, { id: 'rabbit', emoji: '🐰', bg: '#FBCFE8' },
  { id: 'bear', emoji: '🐻', bg: '#D6B48A' }, { id: 'unicorn', emoji: '🦄', bg: '#DDD6FE' },
  { id: 'penguin', emoji: '🐧', bg: '#BAE6FD' }, { id: 'robot', emoji: '🤖', bg: '#CBD5E1' },
  { id: 'alien', emoji: '👽', bg: '#BBF7D0' }, { id: 'ghost', emoji: '👻', bg: '#E0E7FF' },
  { id: 'owl', emoji: '🦉', bg: '#E7D3B0' }, { id: 'octopus', emoji: '🐙', bg: '#FBCFE8' },
  { id: 'dino', emoji: '🦖', bg: '#A7F3D0' }, { id: 'chick', emoji: '🐥', bg: '#FEF08A' },
];

export const AVATAR_PREFIX = 'cartoon:';

export function parseAvatar(value) {
  if (typeof value !== 'string' || !value.startsWith(AVATAR_PREFIX)) return null;
  const id = value.slice(AVATAR_PREFIX.length);
  return AVATARS.find((a) => a.id === id) || null;
}
