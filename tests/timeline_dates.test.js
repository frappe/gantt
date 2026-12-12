// Run with: node --test tests/timeline_dates.test.js (try other TZ values too: the results must not change)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import moment from 'moment';
import * as dates from '../src/timeline/dates.js';

// "abc" makes moment warn that it falls back to Date
moment.suppressDeprecationWarnings = true;

const wall_time = (value) =>
    typeof value === 'string' ? moment.utc(value) : moment(value).utc(true);

const days_between = (from, to) => {
    const list = [];
    for (let day = moment.utc(from); !day.isAfter(to); day.add(1, 'day')) {
        list.push(day.format('YYYY-MM-DD'));
    }
    return list;
};

const SPECIAL_DAYS = [
    '1999-12-31',
    '2000-02-28',
    '2000-02-29',
    '2000-03-01',
    '2023-02-28',
    '2023-03-01',
    '2023-12-31',
    '2024-01-01',
    '2024-02-28',
    '2024-02-29',
    '2024-03-01',
    // clock changes: US, Europe, Australia
    '2024-03-10',
    '2024-03-31',
    '2024-04-07',
    '2024-10-06',
    '2024-10-27',
    '2024-11-03',
    '2100-02-28',
    '2100-03-01',
];

const DAYS = [
    ...new Set([...days_between('2023-12-20', '2025-01-10'), ...SPECIAL_DAYS]),
];
const TIMES = [
    '00:00:00',
    '00:00:59',
    '01:30:00',
    '02:30:00',
    '03:15:45',
    '12:00:00',
    '23:59:59',
];
const DATETIMES = DAYS.flatMap((day) => TIMES.map((time) => `${day} ${time}`));
const ALL = [...DAYS, ...DATETIMES];
const SAMPLE = ALL.filter((_, i) => i % 7 === 0);

const same = (date, m, message) =>
    assert.equal(
        date.getTime(),
        m.valueOf(),
        `${message}: ${date.toISOString()} != ${m.toISOString()}`,
    );

test('parse and format match moment.utc', () => {
    const patterns = [
        dates.DATE,
        dates.DATETIME,
        'YYYY-MM',
        'YYYY',
        'D',
        'DD',
        'HH:mm',
    ];
    for (const value of [
        ...ALL,
        '2024-02-29 10:11:12.5',
        '2024-02-29 10:11:12.123456',
        '2024-02-29T10:11:12',
        '2024-02-29 10:11',
        '2024-02-29 10',
        '2024-02',
    ]) {
        const date = dates.parse(value);
        const m = moment.utc(value);
        same(date, m, value);
        for (const pattern of patterns) {
            assert.equal(dates.format(date, pattern), m.format(pattern), value);
        }
    }
});

test('invalid dates are invalid in both', () => {
    for (const value of [
        '',
        'abc',
        '2023-02-29',
        '2024-02-30',
        '2024-13-01',
        '2024-00-10',
        '2024-04-31',
        '2024-01-01 25:00:00',
        '2024-01-01 10:60:00',
        '2024-01-01 10:00:60',
        '2024-01-01 24:30:00',
    ]) {
        const date = dates.parse(value);
        const m = moment.utc(value);
        assert.equal(dates.is_valid(date), m.isValid(), value);
        assert.equal(dates.format(date, dates.DATE), m.format('YYYY-MM-DD'));
    }
    assert.equal(dates.is_valid(dates.parse(null)), false);
    assert.equal(dates.is_valid(dates.parse(undefined)), false);
});

test('24:00:00 is the next day, as in moment', () => {
    const value = '2024-12-31 24:00:00';
    same(dates.parse(value), moment.utc(value), value);
});

test('a Date or a UTC moment is read as its UTC fields', () => {
    for (const value of SAMPLE) {
        const m = moment.utc(value);
        same(dates.parse(m), wall_time(m), value);
        same(dates.parse(m.toDate()), m, value);
    }
});

test('a local moment is read as its own date and clock time', () => {
    for (const value of SAMPLE) {
        const m = moment(value);
        if (m.isValid()) same(dates.parse(m), wall_time(m), value);
    }
});

test('add minutes, hours and days', () => {
    const minutes = [0, 1, -1, 29.5, 30, -30, 1440, -1440, 0.123, 12345.678];
    const days = [0, 1, -1, 7, -7, 31, 366, -366, 0.5, -0.5, 1.5, -1.5, 2.4];
    for (const value of SAMPLE) {
        const date = dates.parse(value);
        for (const n of minutes) {
            same(
                dates.add_minutes(date, n),
                moment.utc(value).add(n, 'minutes'),
                `${value} + ${n} minutes`,
            );
        }
        for (const n of [0, 7, -7, 1.5]) {
            same(
                dates.add_hours(date, n),
                moment.utc(value).add(n, 'hours'),
                `${value} + ${n} hours`,
            );
        }
        for (const n of days) {
            same(
                dates.add_days(date, n),
                moment.utc(value).add(n, 'days'),
                `${value} + ${n} days`,
            );
        }
    }
});

test('start of day, hour, month, year and every week start', () => {
    try {
        for (let dow = 0; dow < 7; dow++) {
            moment.updateLocale('en', { week: { dow, doy: 6 } });
            for (const value of ALL) {
                same(
                    dates.start_of(dates.parse(value), 'week', dow),
                    moment.utc(value).startOf('week'),
                    `${value} week ${dow}`,
                );
            }
        }
    } finally {
        moment.updateLocale('en', { week: { dow: 0, doy: 6 } });
    }
    for (const value of ALL) {
        const date = dates.parse(value);
        for (const unit of ['day', 'hour', 'month', 'year']) {
            same(
                dates.start_of(date, unit),
                moment.utc(value).startOf(unit),
                `${value} ${unit}`,
            );
        }
        for (const unit of ['day', 'hour']) {
            same(
                dates.end_of(date, unit),
                moment.utc(value).endOf(unit),
                `${value} end of ${unit}`,
            );
        }
        assert.equal(dates.weekday(date), moment.utc(value).day(), value);
    }
});

test('diff in minutes and days, cut towards zero', () => {
    const others = [
        '2024-02-29',
        '2024-02-29 12:00:00',
        '2024-03-31 02:30:00',
        '2024-11-03 01:30:00',
        '2023-12-31 23:59:59',
        '2025-01-01',
        '2024-07-15 00:00:59',
    ];
    for (const value of SAMPLE) {
        for (const other of others) {
            for (const unit of ['minutes', 'days']) {
                assert.equal(
                    dates.diff(dates.parse(value), dates.parse(other), unit),
                    wall_time(value).diff(wall_time(other), unit),
                    `${value} - ${other} in ${unit}`,
                );
            }
        }
    }
});

test('before, after and same, with and without days', () => {
    const others = [
        '2024-02-29',
        '2024-02-29 00:00:00',
        '2024-02-29 23:59:59',
        '2024-03-01',
        '2024-03-31 02:30:00',
    ];
    for (const value of SAMPLE) {
        for (const other of others) {
            const [a, b] = [dates.parse(value), dates.parse(other)];
            const [ma, mb] = [wall_time(value), wall_time(other)];
            const label = `${value} / ${other}`;
            assert.equal(dates.is_before(a, b), ma.isBefore(mb), label);
            assert.equal(dates.is_after(a, b), ma.isAfter(mb), label);
            assert.equal(
                dates.is_before(a, b, 'day'),
                ma.isBefore(mb, 'day'),
                label,
            );
            assert.equal(
                dates.is_after(a, b, 'day'),
                ma.isAfter(mb, 'day'),
                label,
            );
            assert.equal(dates.is_same(a, b), ma.isSame(mb), label);
        }
    }
});

test('max and min', () => {
    const values = ['2024-02-29', '2024-03-31 02:30:00', '2023-12-31'];
    same(
        dates.max(...values.map(dates.parse)),
        moment.max(values.map(wall_time)),
        'max',
    );
    same(
        dates.min(...values.map(dates.parse)),
        moment.min(values.map(wall_time)),
        'min',
    );
    const with_invalid = ['2024-02-29', 'nope', '2023-12-31'];
    assert.equal(
        dates.is_valid(dates.max(...with_invalid.map(dates.parse))),
        moment.max(with_invalid.map(wall_time)).isValid(),
    );
});

test('pushed rows: day steps match moment in the local time zone too', () => {
    // the timeline used local moments here; whole days give the same dates
    for (const value of DAYS) {
        const local = moment(value).add(1, 'day').format('YYYY-MM-DD');
        assert.equal(
            dates.format(dates.add_days(dates.parse(value), 1), dates.DATE),
            local,
            value,
        );
        for (const other of SPECIAL_DAYS) {
            assert.equal(
                dates.diff(dates.parse(value), dates.parse(other), 'days'),
                // local midnights are not 24 hours apart where the clocks change at midnight
                moment.utc(value).diff(moment.utc(other), 'days'),
                `${value} - ${other}`,
            );
        }
    }
});
