import type { ImageMetadata } from 'astro';
import rain from '../assets/lab/S7QGFa7tchE.jpg';
import fire from '../assets/lab/mSX3OyW9Rao.jpg';
import go4x4 from '../assets/lab/8-b_WRQo1TI.jpg';
import {
  trackList,
  whiteNoisePath,
  type WhiteNoiseSlug,
  type WhiteNoiseTrackMeta,
} from './white-noise-tracks';

// Use the original YouTube maxresdefault.jpg, named after the source video ID.
const posters: Record<WhiteNoiseSlug, ImageMetadata> = {
  'kirin-camp-rain': rain,
  fireplace: fire,
  'go4x4-rain': go4x4,
};

export interface WhiteNoiseTrack extends WhiteNoiseTrackMeta {
  slug: WhiteNoiseSlug;
  href: string;
  poster: ImageMetadata;
}

export const tracks: WhiteNoiseTrack[] = trackList.map((track) => ({
  ...track,
  href: whiteNoisePath(track.slug),
  poster: posters[track.slug],
}));

export { whiteNoisePath };
