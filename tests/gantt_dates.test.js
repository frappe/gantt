import test from 'node:test';
import assert from 'node:assert/strict';
import date_utils from '../src/date_utils.js';

const text = (date) => date_utils.format(date, 'YYYY-MM-DD HH:mm');

test('parses ISO times, with and without a zone', () => {
    assert.equal(
        text(date_utils.parse('2025-01-01T09:00')),
        '2025-01-01 09:00',
    );
    assert.equal(
        date_utils.parse('2025-01-01T09:00:00Z').getTime(),
        Date.UTC(2025, 0, 1, 9),
    );
    assert.equal(
        date_utils.parse('2025-01-01T09:00:00+05:30').getTime(),
        Date.UTC(2025, 0, 1, 3, 30),
    );
    for (const zone of ['Z', '+05:30', '-0500'])
        assert.equal(
            text(date_utils.parse(`2025-01-01T00:00:00${zone}`)),
            '2025-01-01 00:00',
        );
});

test('midnight in a zone beside a time is an exact moment', () => {
    assert.equal(date_utils.is_whole_day('2025-01-01T00:00:00Z'), true);
    assert.equal(date_utils.is_whole_day('2025-01-01'), true);
    assert.equal(date_utils.is_whole_day('2025-01-01T04:00:00Z'), false);
    for (const moment of [
        '2025-01-01T00:00:00Z',
        '2025-01-01 00:00:00+00',
        '2025-01-01T05:30:00+0530',
    ])
        assert.equal(
            date_utils.parse_moment(moment).getTime(),
            Date.UTC(2025, 0, 1),
        );
});

test('reads minutes as minutes and not as months', () => {
    assert.deepEqual(date_utils.parse_duration('30min'), {
        duration: 30,
        scale: 'minute',
    });
    assert.deepEqual(date_utils.parse_duration('2m'), {
        duration: 2,
        scale: 'month',
    });
    assert.equal(date_utils.parse_duration('500ms').scale, 'millisecond');
});

test('a month or a year counts by its own length', () => {
    const start = new Date(2025, 0, 1);
    const months = (...date) =>
        date_utils.diff(new Date(...date), start, 'month');
    assert.equal(months(2025, 1, 1), 1);
    assert.equal(months(2025, 2, 1), 2);
    assert.equal(months(2025, 1, 15), 1.5);
    assert.equal(date_utils.diff(new Date(2026, 0, 1), start, 'year'), 1);
});

test('a date comes back the same from its units', () => {
    for (const scale of ['minute', 'hour', 'day', 'month', 'year']) {
        for (const date of [
            new Date(2024, 1, 29),
            new Date(2025, 0, 1),
            new Date(2026, 11, 31),
        ]) {
            const units = date_utils.to_units(date, scale);
            assert.equal(text(date_utils.from_units(units, scale)), text(date));
        }
    }
});
