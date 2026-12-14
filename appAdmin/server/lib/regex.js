// User text must never reach $regex unescaped.
export const escapeRegex = (value, max = 80) => String(value ?? '').slice(0, max).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
