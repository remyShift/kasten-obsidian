import moment from 'moment';
import 'moment/min/locales';
import { describe, expect, it } from 'vitest';
import { formatDate, parseLeadingDate } from '@/shared/dates';
import { teachDatesOf } from './date-locale';

const DAYS = [new Date(2026, 1, 1), new Date(2026, 7, 14), new Date(2026, 11, 31)];
const FORMATS = ['YYYY/MMMM/DD', 'D MMMM YYYY', 'MMMM', 'MMM', 'dddd D', 'ddd', 'dd', 'L', 'Do', 'gggg-[W]ww'];

describe("the dates of Obsidian's language", () => {
  it.each(['de', 'es', 'it', 'ja', 'pl', 'pt-br', 'ru', 'uk', 'zh-cn'])(
    'are written as moment does in %s',
    (locale) => {
      teachDatesOf(locale, moment.localeData(locale));
      for (const day of DAYS) {
        for (const format of FORMATS) {
          expect(`${format}: ${formatDate(day, format, locale)}`).toBe(
            `${format}: ${moment(day).locale(locale).format(format)}`,
          );
        }
      }
    },
  );

  it.each(['de', 'ru'])('are read back in %s', (locale) => {
    teachDatesOf(locale, moment.localeData(locale));
    const name = `${moment(DAYS[1]).locale(locale).format('D MMMM YYYY')} Visit`;
    expect(parseLeadingDate(name, 'D MMMM YYYY', locale)).toEqual(DAYS[1]);
  });

  it('leave the two languages Kasten already has as they are', () => {
    teachDatesOf('fr', moment.localeData('de'));
    expect(formatDate(new Date(2026, 11, 16), 'D MMMM', 'fr')).toBe('16 décembre');
  });
});
