// "Wall time": a Date whose UTC fields hold the date and the clock time, so every day has 24 hours.

export const DATE = 'YYYY-MM-DD';
export const DATETIME = 'YYYY-MM-DD HH:mm:ss';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ISO =
    /^(\d{4})-(\d{2})(?:-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:[.,](\d+))?)?)?(?:Z|[+-]\d{2}:?\d{2})?)?)?$/;

/** A date string, a moment (its own date and clock time), or a Date or time value read in UTC. Invalid gives an Invalid Date. */
export function parse(value) {
    if (typeof value?.format === 'function' && !(value instanceof Date)) {
        return parse(value.format('YYYY-MM-DDTHH:mm:ss.SSS'));
    }
    if (typeof value !== 'string') {
        return new Date(value == null ? NaN : Number(value));
    }
    const match = ISO.exec(value.trim());
    if (!match) return new Date(NaN);
    const [year, month, day = 1, hour = 0, minute = 0, second = 0] = match
        .slice(1, 7)
        .map((part) => (part === undefined ? undefined : Number(part)));
    const ms = match[7] ? Number(match[7].slice(0, 3).padEnd(3, '0')) : 0;
    // 24:00:00 is the end of the day
    const end_of_day = hour === 24 && !minute && !second && !ms;
    if (hour > 23 && !end_of_day) return new Date(NaN);
    const date = new Date(
        Date.UTC(
            year,
            month - 1,
            day,
            end_of_day ? 0 : hour,
            minute,
            second,
            ms,
        ),
    );
    date.setUTCFullYear(year);
    const fits =
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day &&
        minute < 60 &&
        second < 60;
    if (!fits) return new Date(NaN);
    return end_of_day ? new Date(date.getTime() + DAY) : date;
}

export function is_valid(date) {
    return !Number.isNaN(date.getTime());
}

const pad = (number, length = 2) => String(number).padStart(length, '0');

/** Tokens: YYYY, MM, DD, D, HH, mm, ss. */
export function format(date, pattern) {
    if (!is_valid(date)) return 'Invalid date';
    const parts = {
        YYYY: pad(date.getUTCFullYear(), 4),
        MM: pad(date.getUTCMonth() + 1),
        DD: pad(date.getUTCDate()),
        D: String(date.getUTCDate()),
        HH: pad(date.getUTCHours()),
        mm: pad(date.getUTCMinutes()),
        ss: pad(date.getUTCSeconds()),
    };
    return pattern.replace(/YYYY|MM|DD|D|HH|mm|ss/g, (token) => parts[token]);
}

const round_away = (number) =>
    number < 0 ? -Math.round(-number) : Math.round(number);

export function add_minutes(date, minutes) {
    return new Date(date.getTime() + minutes * MINUTE);
}

export function add_hours(date, hours) {
    return new Date(date.getTime() + hours * HOUR);
}

/** Whole days, as moment rounds them. */
export function add_days(date, days) {
    return new Date(date.getTime() + round_away(days) * DAY);
}

/** `week_start`: the first day of the week, 0 for Sunday. */
export function start_of(date, unit, week_start = 0) {
    if (!is_valid(date)) return new Date(NaN);
    const [year, month, day, hour] = [
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
        date.getUTCHours(),
    ];
    const utc = (...args) => {
        const result = new Date(Date.UTC(year, ...args));
        result.setUTCFullYear(year);
        return result;
    };
    if (unit === 'year') return utc(0, 1);
    if (unit === 'month') return utc(month, 1);
    if (unit === 'week') {
        const back = (date.getUTCDay() + 7 - week_start) % 7;
        return add_days(utc(month, day), -back);
    }
    if (unit === 'day') return utc(month, day);
    if (unit === 'hour') return utc(month, day, hour);
    throw new Error(`Unknown unit: ${unit}`);
}

/** The last millisecond of the day or hour. */
export function end_of(date, unit) {
    const step = unit === 'hour' ? HOUR : DAY;
    return new Date(start_of(date, unit).getTime() + step - 1);
}

const abs_floor = (number) =>
    number < 0 ? Math.ceil(number) || 0 : Math.floor(number);

/** Whole minutes or days from `b` to `a`, cut towards zero. */
export function diff(a, b, unit) {
    const step = { minutes: MINUTE, days: DAY }[unit];
    return abs_floor((a.getTime() - b.getTime()) / step);
}

/** With a unit, whether `a` ends before `b`. */
export function is_before(a, b, unit = null) {
    return (unit ? end_of(a, unit) : a).getTime() < b.getTime();
}

/** With a unit, whether `a` starts after `b`. */
export function is_after(a, b, unit = null) {
    return unit
        ? b.getTime() < start_of(a, unit).getTime()
        : a.getTime() > b.getTime();
}

export function is_same(a, b) {
    return a.getTime() === b.getTime();
}

/** An invalid date wins, as in moment. */
export function max(...dates) {
    return dates.reduce((a, b) =>
        !is_valid(b) || b.getTime() > a.getTime() ? b : a,
    );
}

export function min(...dates) {
    return dates.reduce((a, b) =>
        !is_valid(b) || b.getTime() < a.getTime() ? b : a,
    );
}

/** 0 for Sunday. */
export function weekday(date) {
    return date.getUTCDay();
}
