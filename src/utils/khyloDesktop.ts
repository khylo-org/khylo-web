// The Khylo Windows app (Apps/Desktop) shows these same web pages inside its own window. When it does, the web
// app switches to the desktop layout: one top bar with the navigation, the account buttons and the window buttons.
// Ordinary browsers never see it.
//
// The Windows app says it is there through its feature list (NativeShell.AppHost.supports('khylodesktop')).
// For previewing in a normal browser, open the web app once with ?khylodesktop=1 (and ?khylodesktop=0 to stop).

const PREVIEW_KEY = 'khylo_desktop_preview';

export interface KhyloWindowApi {
    minimize?: () => void;
    toggleMaximize?: () => void;
    close?: () => void;
    startSystemMove?: () => void;
    /** edges: "left", "right", "top", "bottom" or two joined by "-", for example "top-left" */
    startSystemResize?: (edges: string) => void;
}

function readPreviewFlag(): boolean {
    try {
        const param = new URLSearchParams(window.location.search).get('khylodesktop');
        if (param === '1') localStorage.setItem(PREVIEW_KEY, '1');
        if (param === '0') localStorage.removeItem(PREVIEW_KEY);
        return localStorage.getItem(PREVIEW_KEY) === '1';
    } catch {
        return false;
    }
}

function readNativeFlag(): boolean {
    try {
        return Boolean(window.NativeShell?.AppHost?.supports?.('khylodesktop'));
    } catch {
        return false;
    }
}

let cached: { native: boolean; preview: boolean } | undefined;

function flags() {
    if (!cached) cached = { native: readNativeFlag(), preview: readPreviewFlag() };
    return cached;
}

/** True inside the Khylo Windows app, or in a browser previewing its layout. */
export function isKhyloDesktop(): boolean {
    const f = flags();
    return f.native || f.preview;
}

/** True only when previewing the desktop layout in a normal browser (window buttons draw but do nothing). */
export function isKhyloDesktopPreview(): boolean {
    const f = flags();
    return !f.native && f.preview;
}

/** The window controls the Windows app offers, or undefined when it offers none. */
export function getKhyloWindowApi(): KhyloWindowApi | undefined {
    const api = (window as unknown as { api?: { window?: KhyloWindowApi } }).api?.window;
    if (api && (api.minimize || api.toggleMaximize || api.close)) return api;
    return undefined;
}

// "Who's watching?" opens once each time the Windows app starts (Docs/SIGN_IN.md). Session storage lasts until the
// app closes, and survives the reload that switching profiles does.
const WHOS_WATCHING_KEY = 'khylo_whos_watching_done';

export function needsWhosWatching(): boolean {
    try {
        return sessionStorage.getItem(WHOS_WATCHING_KEY) !== '1';
    } catch {
        return false;
    }
}

export function markWhosWatchingDone(): void {
    try {
        sessionStorage.setItem(WHOS_WATCHING_KEY, '1');
    } catch {
        // ignore
    }
}
