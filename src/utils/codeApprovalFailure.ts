/**
 * Why a sign-in code couldn't be approved. Only a 404 means the code itself is wrong; anything else is the server
 * or the connection, and saying "that code didn't work" then sends people after the wrong thing.
 */
export const codeApprovalFailure = (error: unknown): string => {
    const failed = error as { status?: number; response?: { status?: number } } | undefined;
    const status = failed?.response?.status ?? failed?.status;

    if (status === 404) return 'That code didn’t work. Codes run out after 10 minutes, so check the device for its current one.';
    if (status === 401) return 'Signing in with a code is turned off on this server.';
    if (status === 403) return 'This profile can’t add devices. Ask a grown-up to do it.';
    return 'Your server couldn’t do that just now, so the code may be fine. Try again in a moment.';
};
