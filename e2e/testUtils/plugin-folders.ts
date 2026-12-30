import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dayName } from './dated-vault';

export const OFFERS = 'Offers';
export const PLANNING = 'Planning';
export const TIMETABLE = `${PLANNING}/Timetable.md`;
export const offerPath = (title: string) => `${OFFERS}/${title}.md`;

const COLUMNS = ['Found', 'Applied', 'Interview', 'Rejected'];
export const WEEK = [
  'My typical week, by hand.',
  '',
  '| Time        | Mon   | Tue    | Wed   | Thu    | Fri                | Sat | Sun |',
  '| ----------- | ----- | ------ | ----- | ------ | ------------------ | --- | --- |',
  '| 09:00-12:00 | Write | Write  | Write | Write  | [[Zettelkasten]]   |     |     |',
  '| 18:30-19:30 | Run   | Korean | Run   | Korean |                    |     |     |',
  '',
].join('\n');

export function addPluginFolders(vaultDir: string, today: Date): void {
  const day = (ago: number) => dayName(new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago));
  const offers = {
    'Acme - Frontend developer': [
      'status: Applied',
      'company: Acme',
      'location: Lyon',
      'link: https://example.com/acme',
      'history:',
      `  - ${day(12)} Found`,
      `  - ${day(9)} Applied`,
    ],
    'Beta - Fullstack developer': [
      'status: Found',
      'company: Beta',
      'location: Paris',
      'history:',
      `  - ${day(2)} Found`,
    ],
    'Gamma - Designer': [
      'status: Interview',
      'company: Gamma',
      'location: Lyon',
      'history:',
      `  - ${day(2)} Found`,
      `  - ${day(1)} Interview`,
    ],
  };
  const columns = ['columns:', ...COLUMNS.map((column) => `  - ${column}`)];
  const project = [...columns, 'followUp:', '  - "Applied: 7"', 'dates:', '  - "Interview: interview"'];
  for (const folder of [OFFERS, PLANNING]) mkdirSync(join(vaultDir, folder), { recursive: true });
  for (const [title, properties] of Object.entries({ ...offers, [OFFERS]: project }))
    writeFileSync(join(vaultDir, offerPath(title)), ['---', ...properties, '---', ''].join('\n'));
  writeFileSync(join(vaultDir, TIMETABLE), WEEK);
}
