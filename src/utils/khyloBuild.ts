/**
 * Whether a server's version is a Khylo build number: V26.12.17, or one of the shapes older servers report
 * (DEV-V26.12.16.01, DEV-V26.10.101). Every Khylo server works with this app, whatever its number.
 */
export const isKhyloBuild = (version: string | null | undefined) => /^(DEV-)?V\d+(\.\d+)+$/i.test(version?.trim() ?? '');
