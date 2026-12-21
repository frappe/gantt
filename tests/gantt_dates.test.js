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

test('formats milliseconds as three digits', () => {
    const date = new Date(2025, 0, 1, 9, 8, 7);

    for (const [milliseconds, expected] of [
        [0, '000'],
        [5, '005'],
        [42, '042'],
        [300, '300'],
    ]) {
        date.setMilliseconds(milliseconds);
        assert.equal(date_utils.format(date, 'ss.SSS'), `07.${expected}`);
        assert.equal(
            date_utils.format(date),
            `2025-01-01 09:08:07.${expected}`,
        );
    }
});

test('midnight in a zone is a day, or a moment when hours follow it', () => {
    const read = (...dates) => date_utils.read_dates(...dates);
    const hour = Date.UTC(2025, 0, 1);
    assert.equal(
        read('2025-01-01T00:00:00Z', '2025-01-01T04:00:00Z')[0].getTime(),
        hour,
    );
    assert.equal(
        read('2025-01-01 00:00:00+00', '2025-01-01 04:00:00+00')[0].getTime(),
        hour,
    );
    for (const end of [
        '2025-01-05T00:00:00Z',
        '2025-01-05T23:59:59.999Z',
        '2025-01-05',
    ])
        assert.deepEqual(
            read('2025-01-01T00:00:00Z', end).slice(0, 2).map(text),
            ['2025-01-01 00:00', '2025-01-05 00:00'],
        );
});

test('a due day never ends before the start, in any zone', () => {
    for (const [start, end] of [
        ['2025-01-01T09:00:00Z', '2025-01-01T00:00:00Z'],
        ['2025-01-01T20:00:00Z', '2025-01-01'],
        ['2025-01-01', '2025-01-01T03:00:00Z'],
    ]) {
        const [from, to] = date_utils.read_dates(start, end);
        assert.ok(
            date_utils.start_of(to, 'day') >= date_utils.start_of(from, 'day'),
        );
    }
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
