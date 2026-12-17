/**
 * A channel's number as people know it ("7", "1204", "4.1"), or '' when it isn't one. Some TV services give their own
 * long id for a stream where the number belongs, which means nothing to anyone.
 */
export const shownChannelNumber = (number?: string | number | null): string => {
    const text = String(number ?? '').trim();
    return /^\d{1,4}(\.\d{1,2})?$/.test(text) ? text : '';
};
