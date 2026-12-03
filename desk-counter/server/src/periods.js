// Today, yesterday, week, month and year: which days each period covers, and
// adding up past days with today's live numbers.
//
// All of this is plain calendar math on the store-local date ("2026-12-03"),
// so it needs no network and is easy to test.

import { DateTime } from 'luxon';
import { formatMoney } from './money.js';

export const WEEK_STARTS = ['sunday', 'monday'];
export const PERIOD_NAMES = ['today', 'yesterday', 'week', 'month', 'year'];

// The first day of each period, as store-local dates. "Week", "month" and
// "year" mean "so far": this week since Sunday (or Monday), this month since
// the 1st, this year since January 1.
export function periodStarts(day, weekStart = 'sunday') {
  // UTC here only so the date arithmetic never meets a daylight-saving jump.
  const d = DateTime.fromISO(day, { zone: 'utc' });
  if (!d.isValid) throw new Error(`Invalid day: ${day}`);
  // Luxon numbers weekdays 1 (Monday) to 7 (Sunday).
  const daysSinceWeekStart = weekStart === 'monday' ? d.weekday - 1 : d.weekday % 7;

  const starts = {
    yesterday: d.minus({ days: 1 }),
    week: d.minus({ days: daysSinceWeekStart }),
    month: d.startOf('month'),
    year: d.startOf('year'),
  };
  // On January 1, "yesterday" and maybe "this week" start in the previous
  // year, so the earliest day to fetch is not always January 1.
  const earliest = DateTime.min(...Object.values(starts));

  return {
    yesterday: starts.yesterday.toISODate(),
    week: starts.week.toISODate(),
    month: starts.month.toISODate(),
    year: starts.year.toISODate(),
    earliest: earliest.toISODate(),
  };
}

// Midnight at the start of a store-local day, as the UTC instant Shopify's
// search understands.
export function localDayStartUtc(day, timeZone) {
  const start = DateTime.fromISO(day, { zone: timeZone }).startOf('day');
  if (!start.isValid) throw new Error(`Invalid day or time zone: ${day} ${timeZone}`);
  return start.toUTC().toISO({ suppressMilliseconds: true });
}

// Adds up per-day totals for days in [fromDay, toDayExclusive). ISO dates
// compare correctly as strings, so plain < and >= work.
export function sumBuckets(buckets, fromDay, toDayExclusive) {
  let orders = 0;
  let revenueMilli = 0;
  for (const [day, bucket] of Object.entries(buckets)) {
    if (day >= fromDay && day < toDayExclusive) {
      orders += bucket.orders;
      revenueMilli += bucket.revenueMilli;
    }
  }
  return { orders, revenueMilli };
}

// Combines today's live totals with the per-day history into the five
// periods the board shows.
export function buildPeriods({ day, today, buckets, weekStart, currency }) {
  const starts = periodStarts(day, weekStart);
  const soFar = (fromDay) => {
    const past = sumBuckets(buckets, fromDay, day);
    return { orders: past.orders + today.orders, revenueMilli: past.revenueMilli + today.revenueMilli };
  };

  const totals = {
    today: { orders: today.orders, revenueMilli: today.revenueMilli },
    yesterday: sumBuckets(buckets, starts.yesterday, day),
    week: soFar(starts.week),
    month: soFar(starts.month),
    year: soFar(starts.year),
  };

  return Object.fromEntries(
    PERIOD_NAMES.map((name) => {
      const money = formatMoney(totals[name].revenueMilli, currency);
      return [name, { orders: totals[name].orders, revenue: money.amount, revenueDisplay: money.display }];
    }),
  );
}
