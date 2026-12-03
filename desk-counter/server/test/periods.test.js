// Which days each period covers, and how past days and today add up.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodStarts, localDayStartUtc, sumBuckets, buildPeriods } from '../src/periods.js';

test('period starts on an ordinary Thursday, weeks starting Sunday', () => {
  assert.deepEqual(periodStarts('2026-12-03', 'sunday'), {
    yesterday: '2026-12-02',
    week: '2026-11-29',
    month: '2026-12-01',
    year: '2026-01-01',
    earliest: '2026-01-01',
  });
});

test('weeks can start on Monday instead', () => {
  assert.equal(periodStarts('2026-12-03', 'monday').week, '2026-11-30');
});

test('on the first day of a period, that period is just today', () => {
  assert.equal(periodStarts('2026-12-06', 'sunday').week, '2026-12-06'); // a Sunday
  assert.equal(periodStarts('2026-12-07', 'monday').week, '2026-12-07'); // a Monday
  assert.equal(periodStarts('2026-12-01', 'sunday').month, '2026-12-01');
});

test('on January 1, yesterday and this week reach into last year', () => {
  // 2027-01-01 is a Friday; that week started on Sunday 2026-12-27.
  assert.deepEqual(periodStarts('2027-01-01', 'sunday'), {
    yesterday: '2026-12-31',
    week: '2026-12-27',
    month: '2027-01-01',
    year: '2027-01-01',
    earliest: '2026-12-27',
  });
});

test('local midnight in UTC follows daylight saving', () => {
  assert.equal(localDayStartUtc('2026-03-08', 'America/New_York'), '2026-03-08T05:00:00Z');
  assert.equal(localDayStartUtc('2026-03-09', 'America/New_York'), '2026-03-09T04:00:00Z');
});

test('sumBuckets includes the first day and excludes the end day', () => {
  const buckets = {
    '2026-12-01': { orders: 1, revenueMilli: 1000 },
    '2026-12-02': { orders: 2, revenueMilli: 2000 },
    '2026-12-03': { orders: 4, revenueMilli: 4000 },
  };
  assert.deepEqual(sumBuckets(buckets, '2026-12-02', '2026-12-03'), { orders: 2, revenueMilli: 2000 });
  assert.deepEqual(sumBuckets(buckets, '2026-12-01', '2026-12-03'), { orders: 3, revenueMilli: 3000 });
  assert.deepEqual(sumBuckets({}, '2026-12-01', '2026-12-03'), { orders: 0, revenueMilli: 0 });
});

test('buildPeriods adds the right past days to today', () => {
  const buckets = {
    '2026-01-15': { orders: 3, revenueMilli: 30000 }, // this year only
    '2026-11-28': { orders: 1, revenueMilli: 10000 }, // Saturday: last week
    '2026-11-30': { orders: 2, revenueMilli: 5000 }, // Monday: this week, last month
    '2026-12-02': { orders: 1, revenueMilli: 2500 }, // yesterday
  };
  const p = buildPeriods({
    day: '2026-12-03',
    today: { orders: 1, revenueMilli: 1000 },
    buckets,
    weekStart: 'sunday',
    currency: 'USD',
  });
  assert.deepEqual(p.today, { orders: 1, revenue: '1.00', revenueDisplay: '$1.00' });
  assert.deepEqual(p.yesterday, { orders: 1, revenue: '2.50', revenueDisplay: '$2.50' });
  assert.deepEqual(p.week, { orders: 4, revenue: '8.50', revenueDisplay: '$8.50' });
  assert.deepEqual(p.month, { orders: 2, revenue: '3.50', revenueDisplay: '$3.50' });
  assert.deepEqual(p.year, { orders: 8, revenue: '48.50', revenueDisplay: '$48.50' });
});
