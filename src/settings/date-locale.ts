import dayjs from 'dayjs';
import type { Locale, Moment } from 'moment';
import { isLanguage } from '@/shared/i18n/language';

const DAYS_IN_A_WEEK = 7;
const MONTHS_IN_A_YEAR = 12;
const DAY_OF_MONTH = 'D';
const LONG_FORMATS = ['LT', 'LTS', 'L', 'LL', 'LLL', 'LLLL'] as const;
/** A format where a language that declines its months writes them as in a date: "14 августа", not "август". */
const IN_A_DATE = 'D MMMM';

/**
 * Gives Kasten's dates the names Obsidian uses in its own language. Kasten knows them in French and English only, and
 * a daily note named after its month would otherwise be looked for, and created, under its English name.
 */
export function teachDatesOf(locale: string, names: Locale): void {
  if (isLanguage(locale)) return;
  const taught = {
    name: locale,
    months: declined((date, format) => names.months(date, format)),
    monthsShort: declined((date, format) => names.monthsShort(date, format)),
    weekdays: names.weekdays(),
    weekdaysShort: names.weekdaysShort(),
    weekdaysMin: names.weekdaysMin(),
    weekStart: names.firstDayOfWeek(),
    yearStart: DAYS_IN_A_WEEK + names.firstDayOfWeek() - names.firstDayOfYear(),
    // Between brackets, as dayjs formats what comes out once more.
    ordinal: (count: number, token: string = DAY_OF_MONTH) => `[${(names.ordinal as Ordinal)(count, token)}]`,
    formats: Object.fromEntries(LONG_FORMATS.map((key) => [key, names.longDateFormat(key)])),
    meridiem: (hour: number, minute: number, isLowercase: boolean) => names.meridiem(hour, minute, isLowercase),
    relativeTime: {},
  };
  // dayjs's types leave out what its own locale files use: declined months, the start of the year, the half of the day.
  dayjs.locale(taught as unknown as ILocale, undefined, true);
}

/** moment's types leave out the second argument: Japanese or Russian number a day and a week differently. */
type Ordinal = (count: number, token: string) => string;

type MonthName = (date: Moment, format: string) => string;

/** The shape dayjs gives months that are declined: a function to write them, and both lists (`s`, `f`) to read them. */
function declined(nameOf: MonthName) {
  const listIn = (format: string) =>
    Array.from({ length: MONTHS_IN_A_YEAR }, (_, month) => nameOf(inMonth(month), format));
  return Object.assign((date: Moment, format: string) => nameOf(date, format), {
    s: listIn(''),
    f: listIn(IN_A_DATE),
  });
}

/** moment only asks a date for its month, which dayjs's dates answer too. */
const inMonth = (month: number) => ({ month: () => month }) as Moment;
