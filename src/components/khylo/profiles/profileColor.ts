// Each profile gets its own color, the same every time and on every page
const PROFILE_COLORS = [ '#d97732', '#3b82f6', '#10b981', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899' ];

export const profileColor = (id: string) => PROFILE_COLORS[parseInt(id.replace(/-/g, '').slice(-4), 16) % PROFILE_COLORS.length] ?? PROFILE_COLORS[0];
