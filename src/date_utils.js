const YEAR = 'year';
const MONTH = 'month';
const DAY = 'day';
const HOUR = 'hour';
const MINUTE = 'minute';
const SECOND = 'second';
const MILLISECOND = 'millisecond';

const MS_PER = {
    [DAY]: 24 * 60 * 60 * 1000,
    [HOUR]: 60 * 60 * 1000,
    [MINUTE]: 60 * 1000,
    [SECOND]: 1000,
    [MILLISECOND]: 1,
};

const ZONE = '(?:Z|([+-]\\d{2}):?(\\d{2})?)$';
const WITH_ZONE = new RegExp(
    `^(\\d{4}-\\d{2}-\\d{2})[T ](\\d{2}:\\d{2}.*?)${ZONE}`,
);
const ZONED_MIDNIGHT = new RegExp(`[T ]00:00(:00(\\.0+)?)?${ZONE}`);
const ZONED_DAY_END = new RegExp(`[T ]23:59(:59(\\.\\d+)?)?${ZONE}`);

export default {
    /**
     * The start and end of a task as Dates, and whether the end is a whole day: it is without a
     * time, or at midnight in any zone. So is a start at midnight in a zone, unless hours follow it.
     */
    read_dates(start, end, has_hours) {
        const is_zoned_day =
            typeof start === 'string' && ZONED_MIDNIGHT.test(start);
        if (is_zoned_day && typeof end === 'string')
            end = end.replace(ZONED_DAY_END, '');
        const is_moment =
            is_zoned_day && (has_hours || this.is_exact_time(end));
        const from = is_moment ? this.parse_moment(start) : this.parse(start);
        const to = this.parse(end);
        if (isNaN(from) || isNaN(to)) return [from, to, false];
        // in the browser's zone a time can fall on the day after or before the one written
        const written = (date) =>
            date instanceof Date
                ? this.start_of(date, 'day')
                : this.parse(date.split(/[ T]/)[0]);
        if (
            this.start_of(to, 'day') < this.start_of(from, 'day') &&
            written(start) <= written(end)
        )
            return [from, this.start_of(from, 'day'), true];
        const is_day =
            !has_hours &&
            !this.is_exact_time(end) &&
            Number(to) === Number(this.start_of(to, 'day'));
        return [from, to, is_day];
    },
    /** Whether it is a time, and not the start or the last second of a day. */
    is_exact_time(date) {
        if (date instanceof Date) {
            const seconds =
                (date.getHours() * 60 + date.getMinutes()) * 60 +
                date.getSeconds();
            return seconds > 0 && seconds < 24 * 60 * 60 - 1;
        }
        return WITH_ZONE.test(date) && !ZONED_MIDNIGHT.test(date);
    },
    /** The exact moment of a text with a time zone. */
    parse_moment(date) {
        const [, day, time, hours, minutes = '00'] = WITH_ZONE.exec(date);
        return new Date(`${day}T${time}${hours ? `${hours}:${minutes}` : 'Z'}`);
    },
    parse_duration(duration) {
        const regex = /([0-9]+)(y|min|ms|m|d|h|s)/gm;
        const matches = regex.exec(duration);
        if (matches !== null) {
            if (matches[2] === 'y') {
                return { duration: parseInt(matches[1]), scale: `year` };
            } else if (matches[2] === 'm') {
                return { duration: parseInt(matches[1]), scale: `month` };
            } else if (matches[2] === 'd') {
                return { duration: parseInt(matches[1]), scale: `day` };
            } else if (matches[2] === 'h') {
                return { duration: parseInt(matches[1]), scale: `hour` };
            } else if (matches[2] === 'min') {
                return { duration: parseInt(matches[1]), scale: `minute` };
            } else if (matches[2] === 's') {
                return { duration: parseInt(matches[1]), scale: `second` };
            } else if (matches[2] === 'ms') {
                return { duration: parseInt(matches[1]), scale: `millisecond` };
            }
        }
    },
    parse(date, date_separator = '-', time_separator = /[.:]/) {
        if (date instanceof Date) {
            return date;
        }
        if (typeof date === 'string') {
            // midnight in a zone stands for the day, which is the same everywhere
            date = date.replace(ZONED_MIDNIGHT, '');
            if (WITH_ZONE.test(date)) return this.parse_moment(date);

            let date_parts, time_parts;
            const parts = date.split(/[ T]/);
            date_parts = parts[0]
                .split(date_separator)
                .map((val) => parseInt(val, 10));
            time_parts = parts[1] && parts[1].split(time_separator);

            // month is 0 indexed
            date_parts[1] = date_parts[1] ? date_parts[1] - 1 : 0;

            let vals = date_parts;

            if (time_parts && time_parts.length) {
                if (time_parts.length === 4) {
                    time_parts[3] = '0.' + time_parts[3];
                    time_parts[3] = parseFloat(time_parts[3]) * 1000;
                }
                vals = vals.concat(time_parts);
            } else {
                vals = vals.concat([0, 0, 0, 0]);
            }

            return new Date(...vals);
        }
    },

    to_string(date, with_time = false) {
        if (!(date instanceof Date)) {
            throw new TypeError('Invalid argument type');
        }
        const vals = this.get_date_values(date).map((val, i) => {
            if (i === 1) {
                // add 1 for month
                val = val + 1;
            }

            if (i === 6) {
                return padStart(val + '', 3, '0');
            }

            return padStart(val + '', 2, '0');
        });
        const date_string = `${vals[0]}-${vals[1]}-${vals[2]}`;
        const time_string = `${vals[3]}:${vals[4]}:${vals[5]}.${vals[6]}`;

        return date_string + (with_time ? ' ' + time_string : '');
    },

    format(date, date_format = 'YYYY-MM-DD HH:mm:ss.SSS', lang = 'en') {
        // Use Intl for calendar-aware parts (year, month, day) so Jalali renders correctly
        const monthLongFmt = new Intl.DateTimeFormat(lang, { month: 'long' });
        const monthShortFmt = new Intl.DateTimeFormat(lang, { month: 'short' });
        const yearFmt = new Intl.DateTimeFormat(lang, { year: 'numeric' });
        const month2Fmt = new Intl.DateTimeFormat(lang, { month: '2-digit' });
        const day2Fmt = new Intl.DateTimeFormat(lang, { day: '2-digit' });
        const dayFmt = new Intl.DateTimeFormat(lang, { day: 'numeric' });
        
        const month_name = monthLongFmt.format(date);
        const month_name_capitalized =
        month_name.charAt(0).toUpperCase() + month_name.slice(1);
        
        const values = this.get_date_values(date).map(d => padStart(d, 2, 0));
        const format_map = {
            // Calendar-aware values
            YYYY: yearFmt.format(date),
            MM: month2Fmt.format(date),
            DD: day2Fmt.format(date),
            D: dayFmt.format(date),
            MMMM: month_name_capitalized,
            MMM: monthShortFmt.format(date),
            // Time values from native Date
            HH: values[3],
            mm: values[4],
            ss: values[5],
            SSS: values[6],
        };

        let str = date_format;
        const formatted_values = [];
        
        Object.keys(format_map)
        .sort((a, b) => b.length - a.length) // big string first
        .forEach((key) => {
            if (str.includes(key)) {
                str = str.replaceAll(key, `$${formatted_values.length}`);
                formatted_values.push(format_map[key]);
            }
        });
        
        formatted_values.forEach((value, i) => {
            str = str.replaceAll(`$${i}`, value);
        });
        
        return str;
    },
    
    diff(date_a, date_b, scale = 'day') {
        scale = scale.replace(/s$/, '');
        return (
            Math.round(
                (this.to_units(date_a, scale) - this.to_units(date_b, scale)) *
                    100,
            ) / 100
        );
    },

    // A day is always 24 hours here, also on the days the clocks change.
    to_units(date, scale) {
        const wall_ms = Date.UTC(...this.get_date_values(date));
        if (scale !== MONTH && scale !== YEAR) {
            return wall_ms / MS_PER[scale];
        }
        const start = this.start_of(date, scale);
        const days =
            (wall_ms - Date.UTC(...this.get_date_values(start))) / MS_PER[DAY];
        return scale === MONTH
            ? date.getFullYear() * 12 +
                  date.getMonth() +
                  days / this.get_days_in_month(date)
            : date.getFullYear() + days / this.get_days_in_year(date);
    },

    // The inverse of `to_units`. Months and years give whole days.
    from_units(units, scale) {
        if (scale === MONTH || scale === YEAR) {
            const whole = Math.floor(units);
            const start =
                scale === MONTH
                    ? new Date(Math.floor(whole / 12), whole % 12, 1)
                    : new Date(whole, 0, 1);
            const length =
                scale === MONTH
                    ? this.get_days_in_month(start)
                    : this.get_days_in_year(start);
            return this.add(start, Math.round((units - whole) * length), DAY);
        }
        const seconds = Math.round((units * MS_PER[scale]) / 1000);
        return new Date(...this.get_utc_date_values(new Date(seconds * 1000)));
    },

    today() {
        const vals = this.get_date_values(new Date()).slice(0, 3);
        return new Date(...vals);
    },

    now() {
        return new Date();
    },

    add(date, qty, scale) {
        qty = parseInt(qty, 10);
        const vals = [
            date.getFullYear() + (scale === YEAR ? qty : 0),
            date.getMonth() + (scale === MONTH ? qty : 0),
            date.getDate() + (scale === DAY ? qty : 0),
            date.getHours() + (scale === HOUR ? qty : 0),
            date.getMinutes() + (scale === MINUTE ? qty : 0),
            date.getSeconds() + (scale === SECOND ? qty : 0),
            date.getMilliseconds() + (scale === MILLISECOND ? qty : 0),
        ];
        return new Date(...vals);
    },

    start_of(date, scale) {
        const scores = {
            [YEAR]: 6,
            [MONTH]: 5,
            [DAY]: 4,
            [HOUR]: 3,
            [MINUTE]: 2,
            [SECOND]: 1,
            [MILLISECOND]: 0,
        };

        function should_reset(_scale) {
            const max_score = scores[scale];
            return scores[_scale] <= max_score;
        }

        const vals = [
            date.getFullYear(),
            should_reset(YEAR) ? 0 : date.getMonth(),
            should_reset(MONTH) ? 1 : date.getDate(),
            should_reset(DAY) ? 0 : date.getHours(),
            should_reset(HOUR) ? 0 : date.getMinutes(),
            should_reset(MINUTE) ? 0 : date.getSeconds(),
            should_reset(SECOND) ? 0 : date.getMilliseconds(),
        ];

        return new Date(...vals);
    },

    clone(date) {
        return new Date(...this.get_date_values(date));
    },

    get_date_values(date) {
        return [
            date.getFullYear(),
            date.getMonth(),
            date.getDate(),
            date.getHours(),
            date.getMinutes(),
            date.getSeconds(),
            date.getMilliseconds(),
        ];
    },

    get_utc_date_values(date) {
        return [
            date.getUTCFullYear(),
            date.getUTCMonth(),
            date.getUTCDate(),
            date.getUTCHours(),
            date.getUTCMinutes(),
            date.getUTCSeconds(),
            date.getUTCMilliseconds(),
        ];
    },

    convert_scales(period, to_scale) {
        const TO_DAYS = {
            millisecond: 1 / 60 / 60 / 24 / 1000,
            second: 1 / 60 / 60 / 24,
            minute: 1 / 60 / 24,
            hour: 1 / 24,
            day: 1,
            month: 30,
            year: 365,
        };
        const { duration, scale } = this.parse_duration(period);
        let in_days = duration * TO_DAYS[scale];
        return in_days / TO_DAYS[to_scale];
    },

    get_days_in_month(date) {
        const no_of_days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

        const month = date.getMonth();

        if (month !== 1) {
            return no_of_days[month];
        }

        // Feb
        const year = date.getFullYear();
        if ((year % 4 === 0 && year % 100 != 0) || year % 400 === 0) {
            return 29;
        }
        return 28;
    },

    get_days_in_year(date) {
        return date.getFullYear() % 4 ? 365 : 366;
    },
};

// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/padStart
function padStart(str, targetLength, padString) {
    str = str + '';
    targetLength = targetLength >> 0;
    padString = String(typeof padString !== 'undefined' ? padString : ' ');
    if (str.length > targetLength) {
        return String(str);
    } else {
        targetLength = targetLength - str.length;
        if (targetLength > padString.length) {
            padString += padString.repeat(targetLength / padString.length);
        }
        return padString.slice(0, targetLength) + String(str);
    }
}
