import { entries } from './data';
import { founderSlug, groupFounders } from './model';
import profiles from './profiles.json';

interface Profile {
  bio?: string;
  source?: string;
  links?: Record<string, string>;
  portraitSource?: string;
}

const information: Record<string, Profile> = profiles;
export const founders = groupFounders(entries);

export function founderInfo(name: string) {
  const profile = information[name];
  const works = founders.get(name) ?? [];
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return {
    initials,
    portrait: profile?.portraitSource ? '/startup-founders/' + founderSlug(name) + '.webp' : null,
    bio: profile?.bio,
    source: profile?.source,
    links: Object.entries(profile?.links ?? {}),
    works,
  };
}
