/**
 * Khylo Server Administration Design System Tokens
 * The same colours as the rest of Khylo (components/khylo/ui/_tokens.scss): near-black surfaces, white for the
 * main action, orange only for state (where you are, on, progress, focus).
 */

export const KHYLO_COLORS = {
    // Core surfaces
    bgApp: '#0B0C0E',
    surfacePrimary: '#17181B',
    surfaceSecondary: '#202124',
    surfaceElevated: '#2B2B2E',
    surfaceHover: 'rgba(255, 255, 255, 0.04)',
    surfaceActive: 'rgba(255, 255, 255, 0.10)',

    // Borders & dividers
    borderSubtle: 'rgba(255, 255, 255, 0.06)',
    borderDefault: 'rgba(255, 255, 255, 0.10)',
    borderStrong: 'rgba(255, 255, 255, 0.18)',
    borderAccent: '#D97732',

    // The main action: white with dark text
    action: '#F3F3F5',
    actionHover: '#FFFFFF',
    actionText: '#0B0C0E',

    // Orange, for state only
    accent: '#D97732',
    accentHover: '#E2843F',
    accentMuted: 'rgba(217, 119, 50, 0.16)',

    // Text & Content
    textPrimary: '#E8E9EB',
    textSecondary: '#A4A8AE',
    textMuted: '#7C8087',
    textInverse: '#0B0C0E',

    // Status Semantics
    status: {
        healthy: {
            fg: '#34D399',
            bg: 'rgba(52, 211, 153, 0.12)',
            border: 'rgba(52, 211, 153, 0.25)'
        },
        warning: {
            fg: '#F59E0B',
            bg: 'rgba(245, 158, 11, 0.12)',
            border: 'rgba(245, 158, 11, 0.25)'
        },
        danger: {
            fg: '#EF4444',
            bg: 'rgba(239, 68, 68, 0.12)',
            border: 'rgba(239, 68, 68, 0.25)'
        },
        info: {
            fg: '#38BDF8',
            bg: 'rgba(56, 189, 248, 0.12)',
            border: 'rgba(56, 189, 248, 0.25)'
        },
        idle: {
            fg: '#94A3B8',
            bg: 'rgba(148, 163, 184, 0.10)',
            border: 'rgba(148, 163, 184, 0.20)'
        }
    }
} as const;

export const KHYLO_TYPOGRAPHY = {
    fontMono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    fontSans: '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif'
} as const;

export const KHYLO_SPACING = {
    sidebarWidth: 232,
    headerHeight: 56,
    contentPadding: 28,
    radiusSm: 6,
    radiusMd: 8,
    radiusLg: 10
} as const;
