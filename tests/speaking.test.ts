import { readdirSync, readFileSync } from 'node:fs';
import matter from 'gray-matter';
import { expect, test } from 'vitest';
import { cityNames, type City } from '@/data/stops';
import { speakingTour } from '@/lib/appearances';
import { recordingId } from '@/lib/recordings';
import { TALKS_DIR, talkFile, talkProblems, type TalkFields } from '@/lib/cms/content';

const archive = readdirSync(TALKS_DIR).filter(file => file.endsWith('.md')).map(file => {
  const { data } = matter(readFileSync(`${TALKS_DIR}/${file}`, 'utf8'));
  return { ...(data as TalkFields), date: new Date(data.date) };
});

test('each location has evidence, repeat visits stay together and unlocated talks stay off the map', () => {
  const tour = speakingTour(archive);
  expect(tour.map(stop => stop.city)).toEqual(cityNames);
  const appearances = tour.flatMap(stop => stop.talks);
  expect(appearances.every(t => t.link.startsWith('https://'))).toBe(true);
  for (const talk of archive) {
    const dates = appearances.filter(t => t.link === talk.link && +t.date === +talk.date);
    expect(dates, talk.conference).toHaveLength(talk.city ? 1 : 0);
  }
  const athens = tour.find(stop => stop.city === 'Athens')!;
  expect(athens.talks.map(t => t.conference)).toEqual(expect.arrayContaining(['Devoxx Greece', 'CityJS']));
  expect(tour[0].talks[0].youtubeId).toBeTruthy();
  expect(tour.find(stop => stop.city === 'Denver')!.talks[0].youtubeId).toBeTruthy();
});

test('the editor and public player agree on valid recording links', () => {
  expect(recordingId('https://www.youtube.com/watch?v=AI5wmnzzBqc&t=3484s')).toBe('AI5wmnzzBqc');
  expect(recordingId('https://youtu.be/AI5wmnzzBqc')).toBe('AI5wmnzzBqc');
  expect(recordingId('https://www.youtube.com/live/AI5wmnzzBqc')).toBe('AI5wmnzzBqc');
  for (const input of ['', 'https://', 'https://example.com/?v=AI5wmnzzBqc', 'https://youtu.be/part']) {
    expect(recordingId(input)).toBeUndefined();
  }
});

test('the editor preserves optional city metadata and rejects an unknown location', () => {
  const fields = { presentation: 'A', conference: 'B', region: 'NA', date: '2024-05-01', link: 'https://example.org' };
  expect(matter(talkFile(fields)).data).not.toHaveProperty('city');
  for (const city of cityNames) {
    const saved = matter(talkFile({ ...fields, city })).data;
    expect(saved.city).toBe(city);
    expect(talkProblems(saved)).toEqual([]);
  }
  expect(talkProblems({ ...fields, city: 'Unknown' as City })).toEqual([expect.stringContaining('city')]);
});
