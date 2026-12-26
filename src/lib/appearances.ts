import { stops, type City } from '@/data/stops';
import { recordingId } from './recordings';

type Appearance = {
  city?: City;
  presentation: string;
  conference: string;
  date: Date;
  link: string;
};

// The tour also includes a ceremony and an appearance where the event, but
// not a session title, is documented. Neither is a talk to feature or book.
const otherAppearances: Appearance[] = [
  {
    city: 'Las Vegas',
    presentation: 'Ruby Awards & Ruby Fellows',
    conference: 'RubyConf',
    date: new Date('2026-07-14'),
    link: 'https://www.youtube.com/watch?v=o9UW4njR-Oc',
  },
  {
    city: 'Punta Cana',
    presentation: 'Caribbean Developers Conference',
    conference: 'Dominican Republic',
    date: new Date('2019-10-04'),
    link: 'https://www.linkedin.com/posts/hummusonrails_home-caribbean-developers-conference-2022-activity-6569676601536192512-DE4z',
  },
];

export function speakingTour(archive: Appearance[]) {
  const appearances = archive
    .filter(talk => talk.city)
    .map(talk => ({ ...talk, youtubeId: recordingId(talk.link) }))
    .sort((a, b) => Number(!!b.youtubeId) - Number(!!a.youtubeId)
      || b.date.getTime() - a.date.getTime() || a.presentation.localeCompare(b.presentation));

  // Keep ceremonies and event-only credits after the talks in that city.
  for (const item of otherAppearances) {
    appearances.push({ ...item, youtubeId: recordingId(item.link) });
  }

  return stops.map(stop => ({
    ...stop,
    talks: appearances.filter(talk => talk.city === stop.city),
  })).filter(stop => stop.talks.length);
}
