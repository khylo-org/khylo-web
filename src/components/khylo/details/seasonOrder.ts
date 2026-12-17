import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

const isRegular = (season: BaseItemDto) => (season.IndexNumber ?? 0) > 0;

/** Numbered seasons first, from the lowest; Specials (season 0) and unnumbered folders such as "DVD Extras" last. */
export const orderSeasons = (seasons: readonly BaseItemDto[]): BaseItemDto[] => [
    ...seasons.filter(isRegular).sort((a, b) => a.IndexNumber! - b.IndexNumber!),
    ...seasons.filter(season => !isRegular(season))
];

/** The season a show opens on: the one Play starts in, else the first. An episode doesn't always say its season's id, only its number. */
export const seasonToOpen = (seasons: readonly BaseItemDto[], next?: BaseItemDto | null): BaseItemDto | undefined =>
    (next?.SeasonId && seasons.find(season => season.Id === next.SeasonId))
    || (next?.ParentIndexNumber != null && seasons.find(season => season.IndexNumber === next.ParentIndexNumber))
    || seasons[0];
