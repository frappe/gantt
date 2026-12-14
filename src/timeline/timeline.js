import {
    DATE,
    DATETIME,
    parse,
    is_valid,
    format as format_date,
    add_minutes,
    add_hours,
    add_days,
    start_of,
    diff,
    is_before,
    is_after,
    is_same,
    max,
    min,
    weekday,
} from './dates';

const HOUR_WIDTH = 44;
const ZOOMS = {
    Hour: { day_width: HOUR_WIDTH * 24, upper: 'day', lower: 'hour' },
    Day: { day_width: 34, upper: 'month', lower: 'day' },
    Week: { day_width: 12, upper: 'month', lower: 'week' },
    Month: { day_width: 4, upper: 'year', lower: 'month' },
};
const TOOLTIP_PARTS = '.gantt-bar, .gantt-point, [data-tooltip]';
const MINUTES_PER_DAY = 1440;
const PHONE = '(max-width: 767.98px)';
// room for the month name to stay on screen while its first days scroll away
const UPPER_LABEL_ROOM = 130;
// browsers can't place things right further than this; Firefox stops first, at about 17.9 million
const MAX_WIDTH = 16000000;

const MIN_DATES_ROOM = 200;

// px from the side, and px for each frame, where a held bar scrolls the dates
const EDGE_ZONE = 24;
const EDGE_SPEED = 0.36;

// px of dates an edge chip needs, as when a panel covers them
const MIN_CHIP_ROOM = 80;

// ms; longer than a browser takes for one
const SMOOTH_SCROLL_TIME = 1500;

// less than this beside a dragged bar is too narrow for its dates
const MIN_LABEL_ROOM = 200;
// px of a letter in the dates of a group
const ROLLUP_LETTER = 7.5;

// rows drawn above and below those on screen, so that scrolling doesn't reach their end
const ROW_BUFFER = 10;

// a longer bar moves by plain days: counting its working days takes too long
const MAX_COUNTED_DAYS = 3660;

const FOCUSABLE = [
    'gantt-name',
    'gantt-bar',
    'gantt-point',
    'gantt-edge',
    'gantt-filter',
    'gantt-toggle-all',
    'es-button',
    'gantt-button',
];

/** What each colour on a Gantt means, in the order the colour key lists them; `texts` has their labels. */
export const STATES = [
    'late',
    'risk',
    'active',
    'planned',
    'draft',
    'done',
    'stopped',
];

/** Every text the timeline shows; {0}, {1} take the values. */
export const DEFAULT_TEXTS = {
    state_late: 'Late',
    state_late_meaning: 'Past its end date and not done',
    state_risk: 'At risk',
    state_risk_meaning: 'Waits for a row that is late',
    state_active: 'In progress',
    state_active_meaning: 'Its start has passed and it is not late',
    state_planned: 'Not started',
    state_planned_meaning: 'Starts later',
    state_draft: 'Draft',
    state_draft_meaning: 'Not submitted yet',
    state_done: 'Done',
    state_done_meaning: 'Finished',
    state_stopped: 'Stopped',
    state_stopped_meaning: 'Cancelled or stopped',
    add_on: 'Add {0} on {1}',
    add_on_date: 'Add on {0}',
    today: '{0} · Today',
    close_all_groups: 'Close all groups',
    open_all_groups: 'Open all groups',
    count_of: '{0} of {1}',
    on_leave_band: 'On leave · {0}',
    filter: 'Filter',
    days_late: '{0}d late',
    late: 'late',
    waits_for: 'waits for {0}',
    end_before_start: 'end is before start',
    no_end_date: 'no end date',
    new: 'new',
    on_leave_more: '{0} on leave {1}, and {2} more',
    on_leave: '{0} on leave {1}',
    on_leave_days: 'on leave {0}',
    on_leave_today: 'on leave today',
    moved: 'moved',
    days_later: '{0}d later',
    days_earlier: '{0}d earlier',
    moved_by: 'moved by {0}',
    days_later_by: '{0}d later by {1}',
    days_earlier_by: '{0}d earlier by {1}',
    one_row_here: '1 row in these dates',
    rows_here: '{0} rows in these dates',
    date_to: '{0} to {1}',
    starts_before: 'starts before {0} ends',
    started_before_end: '{0} starts before it ends',
    clashes_with: 'clashes with {0}',
    clashes_with_more: 'clashes with {0} and {1} more',
    clash_count: '{0} clashing',
    ends_after: 'ends after {0} starts',
    moves_to: 'moves {0} to {1}',
    moves_rows: 'moves {0} rows',
    day_off: '{0} is a day off',
    loading_earlier: 'Loading earlier dates…',
    loading_later: 'Loading later dates…',
    was: 'Was {0}',
};

const ESCAPED = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '`': '&#x60;',
    '=': '&#x3D;',
};

const esc = (text) =>
    text == null
        ? ''
        : String(text).replace(/[&<>"'`=]/g, (char) => ESCAPED[char] || char);

const ICONS = {
    'chevron-down': 'M6 9l6 6 6-6',
    'chevron-right': 'M9 6l6 6-6 6',
    'chevrons-down': 'M7 6l5 5 5-5M7 13l5 5 5-5',
    'chevrons-right': 'M6 17l5-5-5-5M13 17l5-5-5-5',
    'arrow-down': 'M12 5v14M19 12l-7 7-7-7',
    'arrow-up': 'M12 19V5M5 12l7-7 7 7',
    check: 'M20 6L9 17l-5-5',
    plus: 'M12 5v14M5 12h14',
};

const ICON_SIZES = { xs: 12, sm: 16 };

function default_icon_html(name, size = 'sm') {
    const px = ICON_SIZES[size] || 16;
    return `<svg class="icon icon-${size}" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ''}"/></svg>`;
}

const pad = (number) => String(number).padStart(2, '0');

const has_end = (task) => Boolean(task.end) && is_valid(parse(task.end));
/** A task with no end, or one that is no date, ends on its start. */
const task_end = (task) => (has_end(task) ? task.end : task.start);

function is_known_locale(locale) {
    try {
        return Intl.DateTimeFormat.supportedLocalesOf(locale).length > 0;
    } catch {
        return false;
    }
}

const DEFAULTS = {
    zoom: 'Day',
    language: 'en',
    month_first: true,
    // the first day of the week, 0 for Sunday
    week_start: 0,
    today: () => {
        const now = new Date();
        return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    },
    // else a moved bar keeps its calendar days
    keep_working_days: true,
    format_number: (number) => String(number),
    user_name: (user) => String(user ?? ''),
};

const DAY = { day: 'numeric', month: 'short' };
const TIME = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };

/** The timeline of a Gantt: sticky names on the left, sticky dates on top, one row per task. */
export class Timeline {
    /** The width of a day at this zoom, in px. */
    static day_width(zoom) {
        return ZOOMS[zoom].day_width;
    }

    /** The options are listed in the README. The caller's object is copied, not changed. */
    constructor(opts) {
        this.opts = { ...opts };
        for (const [key, value] of Object.entries(DEFAULTS)) {
            if (this.opts[key] == null) this.opts[key] = value;
        }
        this.opts.go_to ||= (date) => this.show_date(date);
        // the browser's clock on the app's today, so a fixed today opens on that day
        this.opts.now ||= () => {
            const now = new Date();
            return `${this.opts.today()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        };
        this.texts = { ...DEFAULT_TEXTS, ...this.opts.texts };
        this.formatters = {};
        this.zoom = ZOOMS[this.opts.zoom] ? this.opts.zoom : DEFAULTS.zoom;
        this.selected_id = null;
        this.show_links = !!opts.show_links;
        // nothing is drawn yet
        this.rows = [];
        this.tasks = [];
        this.opts.tasks ||= [];
        this.keep_tasks(this.opts.tasks);
        this.drawn = new Map();
        this.index_by_key = new Map();
        this.index_by_id = new Map();
        this.make();
    }

    /** A text with its {0}, {1} filled in. */
    text(key, ...values) {
        return this.texts[key].replace(/\{(\d+)\}/g, (match, index) =>
            values[index] !== undefined ? values[index] : match,
        );
    }

    button_html(opts) {
        if (this.opts.button_html) return this.opts.button_html(opts);
        const icon = opts.icon ? this.icon_html(opts.icon, 'sm') : '';
        const label = opts.label
            ? `<span class="gantt-button-label">${esc(opts.label)}</span>`
            : '';
        const attrs = Object.entries(opts.attrs || {})
            .map(([name, value]) => `${esc(name)}="${esc(value)}"`)
            .join(' ');
        const classes = ['gantt-button', opts.css_class]
            .filter(Boolean)
            .join(' ');
        return `<button type="button" class="${esc(classes)}" ${attrs}>${icon}${label}</button>`;
    }

    make_button(opts) {
        const template = document.createElement('template');
        template.innerHTML = this.button_html(opts).trim();
        return template.content.firstElementChild;
    }

    /** Gives a button new content, keeping the element and its listeners. */
    dress_button(el, opts) {
        const fresh = this.make_button(opts);
        el.innerHTML = fresh.innerHTML;
        if (fresh.hasAttribute('data-icon-button')) {
            el.setAttribute('data-icon-button', 'true');
        } else {
            el.removeAttribute('data-icon-button');
        }
    }

    icon_html(name, size) {
        return (this.opts.icon_html || default_icon_html)(name, size);
    }

    /** Dates in the user's language; in English, the day or the month comes first as in their dates. */
    formatter(options) {
        const key = JSON.stringify(options);
        if (!this.formatters[key]) {
            const language = this.opts.language || 'en';
            const english = this.opts.month_first ? 'en-US' : 'en-GB';
            options = {
                ...options,
                timeZone: 'UTC',
                calendar: 'gregory',
                numberingSystem: 'latn',
            };
            const locale = language === 'en' ? english : language;
            this.formatters[key] = new Intl.DateTimeFormat(
                is_known_locale(locale) ? locale : english,
                options,
            );
        }
        return this.formatters[key];
    }

    /** The year too, when one of the dates is in another one. */
    with_year(options, ...dates) {
        const year = this.opts.today().slice(0, 4);
        const other = dates.some((date) => format_date(date, 'YYYY') !== year);
        return other ? { ...options, year: 'numeric' } : options;
    }

    make() {
        this.wrapper = document.createElement('div');
        this.wrapper.className = 'gantt-timeline';
        this.wrapper.classList.toggle('show-links', this.show_links);
        this.loading_el = document.createElement('div');
        this.loading_el.className = 'gantt-loading';
        this.loading_el.hidden = true;
        this.rows_hint = this.make_button({
            variant: 'outline',
            css_class: 'gantt-rows-hint',
        });
        this.rows_hint.addEventListener('click', (e) => {
            const index = this.rows_hint_index;
            this.scroll_to_row(index, 0, 'smooth');
            // the button hides, and a key press needs a place to go on from
            if (!e.detail) this.focus_row(index, ['gantt-bar', 'gantt-point']);
        });
        this.rows_hint.hidden = true;
        this.opts.parent.classList.add('gantt-timeline-host');
        this.opts.parent.replaceChildren(
            this.wrapper,
            this.loading_el,
            this.rows_hint,
        );
        this.make_add_menu();
        this.make_tooltip();
        this.wrapper.addEventListener(
            'scroll',
            () => {
                this.on_scroll();
                if (this.drag?.moved) this.move_drag();
            },
            { passive: true },
        );
        // whoever scrolls on has left the place of the last jump
        for (const event of ['wheel', 'pointerdown', 'keydown']) {
            this.wrapper.addEventListener(
                event,
                () => (this.date_waiting = this.going_to = null),
                { passive: true },
            );
        }
        this.wrapper.addEventListener('click', (e) => this.on_click(e));
        this.wrapper.addEventListener('dblclick', (e) =>
            this.on_double_click(e),
        );
        this.wrapper.addEventListener('keydown', (e) => this.on_keydown(e));
        this.wrapper.addEventListener('pointerdown', (e) =>
            this.on_pointerdown(e),
        );
        this.resize_observer = new ResizeObserver(() => this.update_size());
        this.resize_observer.observe(this.wrapper);
        // the columns hide on phones, also when the window changes but the timeline does not
        this.phone_query = window.matchMedia(PHONE);
        this.on_phone_change = () => this.origin && this.render_late();
        this.phone_query.addEventListener('change', this.on_phone_change);
    }

    /** After its size or the part `get_covered_width` covers changed. */
    update_size() {
        this.tooltip.hide();
        const is_drawn = this.origin && !this.is_hidden;
        if (
            this.render_waiting ||
            (is_drawn &&
                (this.view_width() > this.width ||
                    this.fitting_columns().length !== this.columns.length))
        )
            this.render_late();
        else this.on_scroll();
    }

    /** Removes the timeline from its parent; it can't be used after this. */
    destroy() {
        this.destroyed = true;
        this.cancel_drag();
        this.render_waiting = false;
        this.resize_observer.disconnect();
        this.phone_query.removeEventListener('change', this.on_phone_change);
        cancelAnimationFrame(this.scroll_frame);
        clearTimeout(this.visible_timer);
        this.hide_tooltip();
        this.undelegate_tooltip?.();
        this.add_menu.destroy?.();
        for (const el of [
            this.wrapper,
            this.loading_el,
            this.rows_hint,
            this.tooltip_anchor,
        ]) {
            el.remove();
        }
        this.opts.parent.classList.remove('gantt-timeline-host', 'has-columns');
        this.opts.parent.style.removeProperty('--gantt-columns-width');
    }

    make_add_menu() {
        const make = this.opts.add_menu?.make || make_default_menu;
        this.add_menu = make({
            on_close: (reason) => {
                // for the press that closes it, which reaches the timeline next
                this.add_menu_closing = reason === 'outside';
                setTimeout(() => (this.add_menu_closing = false));
            },
        });
    }

    /** A click by mistake opens only this menu, not `on_add`. */
    show_add_menu(e) {
        const x =
            e.clientX -
            e.target.closest('.gantt-lane').getBoundingClientRect().left;
        const by_hour = this.zoom === 'Hour';
        const date = by_hour
            ? start_of(this.time_at(x), 'hour')
            : this.date_at(x);
        const value = format_date(date, this.opts.datetime ? DATETIME : DATE);
        const when = by_hour
            ? this.format(value)
            : this.format_days(value, value);
        this.add_menu.open(
            [
                {
                    label: this.opts.column_label
                        ? this.text('add_on', this.opts.column_label, when)
                        : this.text('add_on_date', when),
                    icon: 'plus',
                    onclick: () => this.opts.on_add(value),
                },
            ],
            e.clientX,
            e.clientY,
        );
    }

    make_tooltip() {
        // a long bar's middle can be off screen, so the tooltip is at the pointer
        this.tooltip_anchor = document.createElement('div');
        this.tooltip_anchor.className = 'gantt-tooltip-anchor';
        this.opts.parent.append(this.tooltip_anchor);
        const tooltip = this.opts.tooltip || DEFAULT_TOOLTIP;
        this.tooltip = tooltip.make(this.tooltip_anchor);
        const undelegate = tooltip.delegate(
            this.wrapper,
            '.gantt-name > .ellipsis',
        );
        if (typeof undelegate === 'function')
            this.undelegate_tooltip = undelegate;
        this.wrapper.addEventListener('pointerover', (e) => {
            this.on_pointerover(e);
            this.on_row_hover(e);
        });
        this.wrapper.addEventListener('pointermove', (e) =>
            this.place_tooltip(e.clientX),
        );
        this.wrapper.addEventListener('pointerleave', () => {
            this.hide_tooltip();
            this.set_hovered(null);
        });
        this.wrapper.addEventListener('focusin', (e) => this.on_focusin(e));
        this.wrapper.addEventListener('focusout', () => this.hide_tooltip());
        this.wrapper.addEventListener(
            'keydown',
            () => (this.is_tooltip_by_key = false),
        );
        for (const event of ['pointerdown', 'keydown', 'scroll']) {
            this.wrapper.addEventListener(event, () => this.tooltip.hide(), {
                passive: true,
            });
        }
    }

    get is_hidden() {
        return !this.wrapper.clientWidth;
    }

    /** `keep_rows`: rows that load above the ones on screen don't push them away. */
    set_tasks(tasks, { keep_rows = false } = {}) {
        this.opts.tasks = tasks || [];
        // a drag goes on without a draw, and its drop reads these
        this.keep_tasks(this.opts.tasks);
        this.render({ keep_scroll: true, keep_rows });
    }

    set_zoom(zoom) {
        if (!ZOOMS[zoom]) return;
        this.cancel_drag();
        if (!this.origin) {
            this.zoom = zoom;
            return this.render();
        }
        const left = this.wrapper.scrollLeft;
        // today's line stays where it is, or else the middle of the screen does
        const today_x = this.today_x() - left;
        const shows_today = today_x >= 0 && today_x <= this.view_width();
        const offset = shows_today ? today_x : this.view_width() / 2;
        const time = this.time_at(left + offset);
        this.zoom = zoom;
        this.render();
        if (this.go_on()) return;
        const x = shows_today ? this.today_x() : this.x_of(time);
        this.wrapper.scrollTo({ left: Math.max(0, x - offset) });
    }

    /** The wall time at this place, as a Date read in UTC. */
    time_at(x) {
        return add_minutes(this.origin, (x / this.day_width) * MINUTES_PER_DAY);
    }

    /** `show`: the {date, where} to scroll to, as for `scroll_to`. */
    render({ keep_scroll = false, keep_rows = false, show = null } = {}) {
        if (this.destroyed) return;
        // a drag needs its bar, and a hidden timeline has no width or scroll: it draws after that
        this.render_waiting = Boolean(this.drag) || this.is_hidden;
        keep_rows ||= this.keep_rows_waiting;
        this.keep_rows_waiting = this.render_waiting && keep_rows;
        show ||= this.show_waiting;
        this.show_waiting = this.render_waiting ? show : null;
        if (this.render_waiting) return;
        const had_tooltip = this.is_tooltip_by_key;
        this.hide_tooltip();
        const anchor = this.origin && this.time_at(this.wrapper.scrollLeft);
        const focused = this.focused_part();
        const top = this.wrapper.scrollTop;
        const kept = keep_rows && this.row_on_screen();
        this.rows =
            this.opts.get_rows?.() ||
            this.opts.tasks
                .filter((task) => task.start && !task.hidden)
                .map((task) => ({ type: 'task', task }));
        this.grouped = this.rows.some((row) => row.type === 'group');
        this.set_columns();
        this.tasks = this.rows
            .filter((row) => row.type === 'task')
            .map((row) => row.task);
        // also those of closed groups: a save moves them too
        const by_id = [...this.opts.tasks, ...this.tasks].map((task) => [
            String(task.id),
            task,
        ]);
        this.keep_tasks([...new Map(by_id).values()]);
        this.refresh_preview();
        this.clashing = this.find_clashes();
        this.setup_rows();
        this.setup_scale();
        this.wrapper.innerHTML = `
			<div class="gantt-canvas ${
                this.rows.length ? '' : 'empty'
            }" style="width: calc(var(--gantt-name-width, 280px) + ${this.width}px)">
				${this.header_html()}
				<div class="gantt-body" ${this.rows.length ? `role="list"` : ''}>
					<div class="gantt-grid" style="width: ${this.width}px" aria-hidden="true"></div>
					${
                        this.rows.length
                            ? `<div class="gantt-space" aria-hidden="true" style="height: ${this.row_top(
                                  this.rows.length,
                              )}px"></div>`
                            : `<div class="gantt-empty"></div>`
                    }
				</div>
			</div>`;
        if (!this.rows.length) {
            this.wrapper
                .querySelector('.gantt-empty')
                .append(this.opts.get_empty?.() || '');
        }
        // one button for every draw, so a panel it opened stays with it
        if (this.opts.columns_button) {
            this.wrapper
                .querySelector('.gantt-name-head')
                .prepend(this.opts.columns_button);
        }
        this.drawn_days = null;
        if (show) {
            this.first_scroll_done = true;
            this.scroll_to(show.date, show.where, 'auto', { rows: show.rows });
        } else if (keep_scroll && anchor) {
            this.first_scroll_done = true;
            const index = kept ? this.index_by_key.get(kept.key) : undefined;
            let to =
                index === undefined ? top : this.row_top(index) - kept.offset;
            const end = this.wrapper.scrollHeight - this.wrapper.clientHeight;
            // a short list can't keep the row in place: stop on a whole row, not part of one
            if (to > end)
                to = Math.floor(end / this.row_height) * this.row_height;
            this.wrapper.scrollTo({ left: this.x_of(anchor), top: to });
        } else if (!this.first_scroll_done) {
            this.first_scroll_done = true;
            this.scroll_to(this.opts.now());
        }
        this.draw_rows();
        this.draw_scale();
        this.on_scroll();
        this.draw_arrows();
        // a chip can't take the focus while it is hidden
        this.update_edges();
        this.restoring_focus = { had_tooltip };
        this.restore_focus(focused);
        this.restoring_focus = null;
        const waiting = this.date_waiting;
        if (waiting && this.is_drawn(waiting.date)) {
            // again when its rows come
            this.set_going('smooth', waiting);
            this.go_on();
        } else if (keep_scroll && !show) this.go_on();
    }

    render_late() {
        this.render({ keep_scroll: true });
        if (!this.render_waiting && !this.destroyed) this.opts.on_late_draw?.();
    }

    /** Every row has the same height, so a row's place is known also when it is not drawn. */
    setup_rows() {
        const style = getComputedStyle(this.wrapper);
        this.row_height =
            parseFloat(style.getPropertyValue('--gantt-row-height')) || 40;
        // the rows on the page, by their place in `rows`
        this.drawn = new Map();
        this.index_by_key = new Map();
        // the first one, when a row is in more than one group
        this.index_by_id = new Map();
        this.rows.forEach((row, index) => {
            this.index_by_key.set(this.row_key(row), index);
            const id = row.type === 'task' ? String(row.task.id) : null;
            if (id !== null && !this.index_by_id.has(id))
                this.index_by_id.set(id, index);
        });
    }

    row_key({ type, key, group, task }) {
        return JSON.stringify(
            type === 'task' ? [type, group, String(task.id)] : [type, key],
        );
    }

    row_top(index) {
        return index * this.row_height;
    }

    /** The places of the rows on screen, `last` not included; with `whole`, not those cut off. */
    rows_on_screen(whole = false, top = this.wrapper.scrollTop) {
        const header =
            this.wrapper.querySelector('.gantt-header')?.offsetHeight || 0;
        // until the page sets its height, the timeline is as tall as all its rows
        const height =
            Math.min(this.wrapper.clientHeight, window.innerHeight) - header;
        const first = top / this.row_height;
        const last = (top + height) / this.row_height;
        return whole
            ? { first: Math.ceil(first), last: Math.floor(last) }
            : { first: Math.floor(first), last: Math.ceil(last) };
    }

    /** Whether all of a row is below the header and above the bottom. */
    is_row_on_screen(index) {
        const { first, last } = this.rows_on_screen(true);
        return index >= first && index < last;
    }

    /** Draws the rows near the screen, and those `also` asked for; the others are only space. */
    /** `stale`: row elements to drop; not before the scroll is read, as a shorter list loses it. */
    draw_rows(also = [], stale = []) {
        if (!this.rows.length) {
            this.edges = [];
            return;
        }
        const { drawn } = this;
        const wanted = new Set(also);
        const { first, last } = this.rows_on_screen();
        for (let i = first - ROW_BUFFER; i < last + ROW_BUFFER; i++)
            wanted.add(i);
        for (const [index, { el }] of drawn) {
            if (this.drag && el.contains(this.drag.el)) wanted.add(index);
            // Tab goes to the rows next to it
            if (el.contains(document.activeElement)) {
                [index - 1, index, index + 1].forEach((i) => wanted.add(i));
            }
        }
        stale.forEach((el) => el.remove());
        for (const [index, { el }] of drawn) {
            if (wanted.has(index)) continue;
            el.remove();
            drawn.delete(index);
        }
        const indexes = [...wanted]
            .filter((index) => index >= 0 && index < this.rows.length)
            .sort((a, b) => a - b);
        const added = indexes.filter((index) => !drawn.has(index));
        const template = document.createElement('template');
        template.innerHTML = added
            .map((index) => this.any_row_html(this.rows[index]))
            .join('');
        const elements = [...template.content.children];
        added.forEach((index, i) => {
            const el = elements[i];
            el.setAttribute('role', 'listitem');
            el.setAttribute('aria-setsize', this.rows.length);
            el.setAttribute('aria-posinset', index + 1);
            drawn.set(index, { el, edge: this.edge_of(el, this.rows[index]) });
        });
        let previous = this.wrapper.querySelector('.gantt-grid');
        let next = 0;
        for (const index of indexes) {
            const { el } = drawn.get(index);
            el.style.marginTop = this.row_top(index - next) + 'px';
            // one that is in its place keeps its focus and its drag
            if (previous.nextElementSibling !== el) previous.after(el);
            previous = el;
            next = index + 1;
        }
        this.wrapper.querySelector('.gantt-space').style.height =
            this.row_top(this.rows.length - next) + 'px';
        this.mark_labels_on_today(added.map((index) => drawn.get(index).el));
        this.edges = indexes
            .map((index) => drawn.get(index).edge)
            .filter(Boolean);
    }

    edge_of(el, { type, task }) {
        if (type !== 'task') {
            const dates = el.querySelector('.gantt-rollup-dates');
            return dates && { dates, x: parseFloat(dates.style.left) };
        }
        const label = el.querySelector('.gantt-label');
        return {
            el: el.querySelector('.gantt-edge'),
            label,
            task,
            bar: this.bar_of(this.shown(task)),
            label_x: parseFloat(label.style.left),
        };
    }

    /** The selected row when it is on screen, or else the first one that is, and how far down. */
    row_on_screen() {
        if (!this.rows) return null;
        const { first, last } = this.rows_on_screen(true);
        const rows = this.rows
            .slice(first, last)
            .map((row, i) => ({ row, index: first + i }))
            .filter(({ row }) => row.type !== 'more');
        const found =
            rows.find(
                ({ row }) =>
                    row.task && String(row.task.id) === this.selected_id,
            ) ||
            rows.find(({ row }) => row.task) ||
            rows[0];
        if (!found) return null;
        const offset = this.row_top(found.index) - this.wrapper.scrollTop;
        return { key: this.row_key(found.row), offset };
    }

    /** What has the focus, to find it again after it is drawn again. */
    focused_part() {
        const el = document.activeElement;
        const name =
            this.wrapper.contains(el) &&
            el !== this.wrapper &&
            FOCUSABLE.find((part) => el.classList.contains(part));
        if (!name) return null;
        const [index] =
            [...this.drawn].find(([, row]) => row.el.contains(el)) || [];
        const key = index === undefined ? null : this.row_key(this.rows[index]);
        return { name, key, index, id: el.dataset.id };
    }

    restore_focus(part) {
        if (!part) return;
        const { name, key, id } = part;
        if (!key) {
            this.wrapper
                .querySelector(`.${name}`)
                ?.focus({ preventScroll: true });
            if (!this.wrapper.contains(document.activeElement))
                this.focus_row(0);
            return;
        }
        // it can be in another group now
        const index =
            this.index_by_key.get(key) ??
            this.index_by_id.get(id) ??
            // gone: the row that took its place
            Math.min(part.index, this.rows.length - 1);
        this.focus_row(index, [name, 'gantt-name', 'gantt-bar', 'gantt-point']);
    }

    /** Focuses the first of these parts that shows: a phone has no names. */
    focus_row(index, names = ['gantt-name', 'gantt-bar', 'gantt-point']) {
        if (!this.rows[index]) return;
        this.draw_rows([index - 1, index, index + 1]);
        const { el } = this.drawn.get(index);
        for (const name of names) {
            el.querySelector(`.${name}`)?.focus({ preventScroll: true });
            if (el.contains(document.activeElement)) return;
        }
    }

    focus_task(id) {
        this.focus_row(this.index_by_id.get(String(id)));
    }

    focus_first() {
        if (this.rows.length) this.focus_row(0);
        else
            this.wrapper
                .querySelector('.es-button, .gantt-button')
                ?.focus({ preventScroll: true });
    }

    setup_scale() {
        this.day_width = ZOOMS[this.zoom].day_width;
        const today = parse(this.opts.today());
        const range = this.opts.get_range?.() || this.tasks_range(today);
        const screen_days = Math.ceil(
            (this.wrapper.clientWidth || window.innerWidth) / this.day_width,
        );
        const most = this.max_days;
        this.origin = max(
            add_days(start_of(parse(range.from), 'day'), -screen_days),
            add_days(today, -most),
        );
        const last = min(
            add_days(start_of(parse(range.to), 'day'), screen_days),
            add_days(today, most),
        );
        this.days = diff(last, this.origin, 'days') + 1;
        this.width = this.days * this.day_width;
    }

    /** From the first start to the last end of the tasks, and today. */
    tasks_range(today) {
        let [from, to] = [today, today];
        for (const task of this.tasks) {
            const shown = this.shown(task);
            for (const value of [shown.start, shown.end]) {
                const date = value && parse(value);
                if (!date || !is_valid(date)) continue;
                if (is_before(date, from)) from = date;
                if (is_after(date, to)) to = date;
            }
        }
        return { from, to };
    }

    /** How far from today the timeline can go. */
    get max_days() {
        return Math.floor(MAX_WIDTH / 2 / this.day_width);
    }

    can_reach(date) {
        const today = parse(this.opts.today());
        return Math.abs(diff(parse(date), today, 'days')) < this.max_days;
    }

    is_drawn(date) {
        if (!this.origin) return false;
        const x = this.x_of(date);
        return x >= 0 && x <= this.width;
    }

    x_of(value) {
        return (
            (diff(parse(value), this.origin, 'minutes') / MINUTES_PER_DAY) *
            this.day_width
        );
    }

    /** A label today's line runs through gets a background, so the line stops at it. */
    mark_labels_on_today(rows) {
        const x = this.today_x();
        for (const row of rows) {
            for (const label of row.querySelectorAll(
                '.gantt-label:not(.inside)',
            )) {
                const left = Number.parseFloat(label.style.left);
                label.classList.toggle(
                    'on-today',
                    left < x && left + label.offsetWidth > x,
                );
            }
        }
    }

    /** Where today's line is: now, or the middle of today on a timeline of days. */
    today_x() {
        return this.opts.datetime
            ? this.x_of(this.opts.now())
            : this.x_of(this.opts.today()) + this.day_width / 2;
    }

    /** The day at this place, as a Date read in UTC. */
    date_at(x) {
        return add_days(this.origin, Math.floor(x / this.day_width));
    }

    bar_of(task) {
        const x = this.x_of(task.start);
        if (task.point)
            return {
                x: this.opts.datetime ? x : x + this.day_width / 2,
                width: 0,
            };
        const last = parse(task_end(task));
        const end =
            !is_valid(last) || is_before(last, parse(task.start))
                ? task.start
                : task_end(task);
        const right = this.has_whole_days(task)
            ? this.x_of(start_of(parse(end), 'day')) + this.day_width
            : this.x_of(end);
        return { x, width: Math.max(6, right - x) };
    }

    /** Whether its bar runs through its last day; hours show where 00:00 is. */
    has_whole_days(task) {
        if (!this.opts.datetime) return true;
        if (task.whole_days != null) return Boolean(task.whole_days);
        return this.zoom !== 'Hour' && this.has_no_times(task);
    }

    has_no_times(task) {
        return [task.start, task.end].every(
            (date) =>
                date && is_same(parse(date), start_of(parse(date), 'day')),
        );
    }

    /** The end as it is drawn: a last day without a time counts whole. */
    busy_until(task) {
        const end = task_end(task);
        if (
            !this.opts.datetime ||
            task.point ||
            this.has_no_end(task) ||
            !this.has_whole_days(task)
        )
            return end;
        return format_date(add_days(start_of(parse(end), 'day'), 1), DATETIME);
    }

    /** Whether the task has no end of its own: drags keep it without one. */
    has_no_end(task) {
        return task.no_end ?? (!task.point && !has_end(task));
    }

    /** Whether the end is before the start: the bar is drawn at its start. */
    has_bad_dates(task) {
        if (task.bad_dates != null) return Boolean(task.bad_dates);
        const end = parse(task_end(task));
        return is_valid(end) && is_before(end, parse(task.start));
    }

    /** The part of a bar that is on the canvas; its width is 0 when none is. */
    clip({ x, width }) {
        const left = Math.max(0, x);
        return {
            x: left,
            width: Math.max(0, Math.min(this.width, x + width) - left),
        };
    }

    label_x(task, bar) {
        return task.point ? bar.x + 10 : bar.x + bar.width + 8;
    }

    /** The columns beside the name: { key, label, width, align, html(task) }. */
    set_columns() {
        this.all_columns = this.opts.get_columns?.() || [];
        this.columns = this.fitting_columns();
        const width = this.columns.reduce(
            (sum, column) => sum + column.width,
            0,
        );
        // on the parent: the buttons over the timeline are placed by it too
        const { parent } = this.opts;
        for (const el of [parent, this.wrapper])
            el.classList.toggle('has-columns', this.columns.length > 0);
        parent.style.setProperty('--gantt-columns-width', `${width}px`);
    }

    /** The columns that leave room for the dates, from the first one on. */
    fitting_columns() {
        if (this.is_phone()) return [];
        const style = getComputedStyle(this.wrapper);
        const title_width =
            parseFloat(style.getPropertyValue('--gantt-title-width')) || 240;
        let room =
            this.wrapper.clientWidth -
            (this.opts.get_covered_width?.() || 0) -
            title_width -
            MIN_DATES_ROOM;
        const end = this.all_columns.findIndex(
            ({ width }) => (room -= width) < 0,
        );
        return end === -1 ? this.all_columns : this.all_columns.slice(0, end);
    }

    columns_head_html() {
        return this.columns
            .map(
                (column) =>
                    `<span class="gantt-cell ellipsis ${esc(column.align || '')}" style="width: ${
                        column.width
                    }px">${esc(column.label)}</span>`,
            )
            .join('');
    }

    cells_html(task) {
        if (!this.columns.length) return '';
        return this.columns
            .map((column) => {
                const html = column.html(task);
                const text =
                    html || html === 0
                        ? html
                        : `<span class="gantt-cell-empty">–</span>`;
                return `<span class="gantt-cell ${esc(column.align || '')}" style="width: ${column.width}px">${text}</span>`;
            })
            .join('');
    }

    header_html() {
        return `
			<div class="gantt-header">
				<div class="gantt-name-head">${this.toggle_all_html()}<span class="gantt-name-label ellipsis">${esc(
                    this.opts.column_label,
                )}</span>${this.columns_head_html()}</div>
				<div class="gantt-scale" data-zoom="${this.zoom}" style="width: ${this.width}px"></div>
			</div>`;
    }

    /** Draws the header's dates and the shading: only what is on screen, and a screen each side. */
    draw_scale() {
        const left = Math.floor(this.wrapper.scrollLeft / this.day_width);
        const count = Math.ceil(this.view_width() / this.day_width);
        // and the day that is only partly on screen
        const right = Math.min(this.days, left + count + 1);
        if (
            this.drawn_days &&
            left >= this.drawn_days.first &&
            right <= this.drawn_days.last
        ) {
            return;
        }
        const { upper, lower } = ZOOMS[this.zoom];
        const begin = start_of(
            start_of(add_days(this.origin, left - count), upper),
            lower === 'week' ? 'week' : 'day',
            this.opts.week_start,
        );
        this.drawn_days = {
            first: Math.max(0, diff(begin, this.origin, 'days')),
            last: Math.min(this.days, right + count),
        };
        const scale = this.wrapper.querySelector('.gantt-scale');
        scale.innerHTML = this.scale_html();
        this.wrapper.querySelector('.gantt-grid').innerHTML = this.grid_html();
        this.upper_labels = [...scale.querySelectorAll('.gantt-upper')];
    }

    scale_html() {
        const { upper, lower } = this.units();
        const today = this.opts.today();
        const upper_html = upper
            .map(
                (unit) =>
                    `<div class="gantt-upper" data-x="${unit.x}" data-width="${
                        unit.width
                    }" style="left: ${unit.x}px; max-width: ${unit.width}px">${esc(
                        unit.today
                            ? this.text('today', unit.label)
                            : unit.label,
                    )}</div>`,
            )
            .join('');
        const lower_html = lower
            .map(
                (unit) =>
                    `<div class="gantt-lower ${unit.muted ? 'muted' : ''} ${
                        unit.key === today && this.zoom === 'Day' ? 'today' : ''
                    }" style="left: ${unit.x}px; width: ${unit.width}px"><span>${
                        unit.label
                    }</span></div>`,
            )
            .join('');
        return upper_html + lower_html;
    }

    units() {
        const zoom = ZOOMS[this.zoom];
        const upper = [];
        const lower = [];
        const today = this.opts.today();
        for (let i = this.drawn_days.first; i < this.drawn_days.last; i++) {
            const day = add_days(this.origin, i);
            const x = i * this.day_width;
            const weekend = this.is_off(day);
            const upper_key = this.unit_key(day, zoom.upper);
            if (upper.at(-1)?.key !== upper_key) {
                upper.push({
                    key: upper_key,
                    label: this.unit_label(day, zoom.upper, true),
                    x,
                    width: 0,
                    today: zoom.upper === 'day' && upper_key === today,
                });
            }
            upper.at(-1).width += this.day_width;
            if (zoom.lower === 'hour') {
                for (let hour = 0; hour < 24; hour++) {
                    lower.push({
                        key: `${upper_key} ${hour}`,
                        label: String(hour).padStart(2, '0') + ':00',
                        x: x + hour * HOUR_WIDTH,
                        width: HOUR_WIDTH,
                        muted: weekend || this.is_night(hour),
                    });
                }
                continue;
            }
            const lower_key = this.unit_key(day, zoom.lower);
            if (lower.at(-1)?.key !== lower_key) {
                lower.push({
                    key: lower_key,
                    label: this.unit_label(day, zoom.lower, false),
                    x,
                    width: 0,
                    muted: zoom.lower === 'day' && weekend,
                });
            }
            lower.at(-1).width += this.day_width;
        }
        return { upper, lower };
    }

    unit_key(day, unit) {
        if (unit === 'day') return format_date(day, DATE);
        if (unit === 'week') return format_date(this.week_of(day), DATE);
        if (unit === 'month') return format_date(day, 'YYYY-MM');
        return format_date(day, 'YYYY');
    }

    week_of(day) {
        return start_of(day, 'week', this.opts.week_start);
    }

    unit_label(day, unit, upper) {
        const label = (options, date = day) =>
            this.formatter(options).format(date);
        if (unit === 'day')
            return upper
                ? label({ weekday: 'short', ...DAY })
                : format_date(day, 'D');
        if (unit === 'week') return label(DAY, this.week_of(day));
        if (unit === 'month')
            return upper
                ? label({ month: 'long', year: 'numeric' })
                : label({ month: 'short' });
        return format_date(day, 'YYYY');
    }

    is_night(hour) {
        return hour < 9 || hour >= 18;
    }

    grid_html() {
        const shades = [];
        if (this.zoom === 'Day' || this.zoom === 'Hour') {
            for (let i = this.drawn_days.first; i < this.drawn_days.last; i++) {
                const day = add_days(this.origin, i);
                const x = i * this.day_width;
                if (this.is_off(day)) {
                    const holiday =
                        this.opts.get_calendar?.()?.holidays?.[
                            format_date(day, DATE)
                        ];
                    const label =
                        this.zoom === 'Day' && !holiday?.weekly_off
                            ? holiday?.label
                            : '';
                    shades.push([x, this.day_width, label]);
                } else if (this.zoom === 'Hour') {
                    shades.push(
                        [x, 9 * HOUR_WIDTH],
                        [x + 18 * HOUR_WIDTH, 6 * HOUR_WIDTH],
                    );
                }
            }
        }
        return `
			${shades
                .map(
                    ([x, w, label]) =>
                        `<div class="gantt-off" style="left: ${x}px; width: ${w}px">${
                            label
                                ? `<span class="gantt-holiday">${esc(label)}</span>`
                                : ''
                        }</div>`,
                )
                .join('')}
			<div class="gantt-today" style="left: ${this.today_x()}px"></div>`;
    }

    /** The row's own days off, when an app sends them; null when the shared calendar decides. */
    own_off(task) {
        return this.opts.get_calendar?.()?.off?.[String(task.id)] || null;
    }

    /** A day in `own`, or else a holiday, or a weekend when no calendar covers the day. */
    is_off(day, own = null) {
        day = parse(day);
        const date = format_date(day, DATE);
        if (own)
            return own.some((range) => range.from <= date && date <= range.to);
        const { holidays, covered } = this.opts.get_calendar?.() || {};
        if (holidays?.[date]) return true;
        if (covered?.some((range) => range.from <= date && date <= range.to))
            return false;
        return [0, 6].includes(weekday(day));
    }

    /** Null for a range too long to count, or with a date that is not valid. */
    working_days(start, end, own = null) {
        let count = 0;
        const last = parse(end);
        let day = parse(start);
        if (!is_valid(last) || !is_valid(day)) return null;
        if (diff(last, day, 'days') > MAX_COUNTED_DAYS) return null;
        for (; !is_after(day, last, 'day'); day = add_days(day, 1)) {
            if (!this.is_off(day, own)) count++;
        }
        return count;
    }

    /** As a date string, or a date and time one on a timeline of times. */
    date_string(date) {
        return format_date(date, this.opts.datetime ? DATETIME : DATE);
    }

    /** The day itself, or the next working one, going back when `step` is -1. */
    working_day(day, step = 1, own = null) {
        let working = parse(day);
        for (let i = 0; i < MAX_COUNTED_DAYS; i++) {
            if (!this.is_off(working, own)) return this.date_string(working);
            working = add_days(working, step);
        }
        return this.date_string(day);
    }

    /** The day `count` working days on from `start`, which is one. */
    add_working_days(start, count, own = null) {
        let day = parse(start);
        let left = count - 1;
        for (let i = 0; left > 0; i++) {
            if (i > MAX_COUNTED_DAYS)
                return this.date_string(add_days(parse(start), count - 1));
            day = add_days(day, 1);
            if (!this.is_off(day, own)) left--;
        }
        return this.date_string(day);
    }

    /** Where whole days are, as leave is. */
    days_style({ from, to }, offset = 0) {
        const days = diff(parse(to), parse(from), 'days') + 1;
        return `left: ${this.x_of(from) - offset}px; width: ${days * this.day_width}px`;
    }

    busy_bands(ranges, offset = 0) {
        return ranges
            .map(
                (range) =>
                    `<div class="gantt-busy" style="${this.days_style(range, offset)}"></div>`,
            )
            .join('');
    }

    any_row_html(row) {
        if (row.type === 'group') return this.group_row_html(row);
        if (row.type === 'more') return this.more_row_html(row);
        return this.row_html(row.task, row.group);
    }

    toggle_all_html() {
        if (!this.grouped) return '';
        const all_open = this.rows.every(
            (row) => row.type !== 'group' || row.open,
        );
        const label = all_open
            ? this.text('close_all_groups')
            : this.text('open_all_groups');
        return this.button_html({
            icon: all_open ? 'chevrons-down' : 'chevrons-right',
            variant: 'ghost',
            size: 'xs',
            attrs: { 'aria-label': label, 'data-tooltip': label },
            css_class: 'gantt-toggle-all',
        });
    }

    group_row_html(row) {
        const span = row.span && this.shown_span(row.span);
        return `
			<div class="gantt-row gantt-group-row" data-row-group="${esc(row.key)}">
				<button type="button" class="gantt-name gantt-group" data-group="${esc(row.key)}" aria-expanded="${
                    row.open
                }">
					${this.icon_html(row.open ? 'chevron-down' : 'chevron-right', 'sm')}
					<span class="gantt-group-label">${row.label_html}</span>
					<span class="gantt-group-count">${this.group_count(row)}${this.note_list_html(
                        span?.notes || [],
                    )}${this.away_html(row.user)}</span>
				</button>
				<div class="gantt-lane" style="width: ${this.width}px">${
                    // its dates are readable over leave
                    row.user ? this.user_busy_html(row.user) : ''
                }${this.rollup_html(span, row.user)}</div>
			</div>`;
    }

    /** The group's bar with its rows at the dates they would move to, and its free time. */
    shown_span(span) {
        const notes_for = (tasks) => [
            ...((typeof span.notes === 'function'
                ? span.notes(tasks)
                : span.notes) || []),
        ];
        if (!span.tasks) return { ...span, notes: notes_for([]) };
        const tasks = span.tasks.map((task) => this.shown(task));
        // a stopped row does not take the time
        const takes_time = (task) => !span.gaps || task.state !== 'stopped';
        const rows = tasks
            .filter(
                (task) =>
                    task.start && !this.has_bad_dates(task) && takes_time(task),
            )
            .map((task) => ({
                start: task.start,
                end: task_end(task),
                whole_days: this.has_whole_days(task),
                state: task.state,
            }))
            .filter(({ start, end }) => !is_before(parse(end), parse(start)))
            .sort((a, b) => parse(a.start) - parse(b.start));
        const notes = notes_for(tasks);
        if (!rows.length) return { ...span, notes };
        // a row without a state says nothing
        const rank = (state) =>
            STATES.includes(state) ? STATES.indexOf(state) : STATES.length;
        const ends_before = (a, b) =>
            is_before(parse(this.busy_until(a)), parse(this.busy_until(b)));
        const parts = [];
        let last = null;
        for (const row of rows) {
            if (
                !last ||
                (span.gaps && !this.overlaps(this.busy_until(last), row.start))
            )
                parts.push((last = { ...row }));
            if (ends_before(last, row))
                Object.assign(last, {
                    end: row.end,
                    whole_days: row.whole_days,
                });
            if (rank(row.state) < rank(last.state)) last.state = row.state;
        }
        const { end, whole_days } = parts.reduce((last, part) =>
            ends_before(last, part) ? part : last,
        );
        const clashing = span.tasks.filter((task) =>
            this.clashing.has(String(task.id)),
        ).length;
        if (clashing)
            notes.push(['warning', this.text('clash_count', clashing)]);
        return {
            start: rows[0].start,
            end,
            whole_days,
            state: span.state,
            parts,
            notes,
        };
    }

    /** One thin bar for the loaded rows of a group, with their dates. */
    rollup_html(span, user) {
        if (!span) return '';
        const is_one_day = !is_before(
            parse(span.start),
            parse(span.end),
            'day',
        );
        const dates = esc(
            is_one_day
                ? this.format_range(span.start, span.end, false)
                : this.format_days(span.start, span.end),
        );
        const bar = this.bar_of({ ...span, point: false });
        const bars = (span.parts || [span]).map((part) => {
            const { x, width } = this.clip(
                this.bar_of({ ...part, point: false }),
            );
            const of_part = part.state || span.state;
            const state = of_part ? `state-${esc(of_part)}` : '';
            return width
                ? `<div class="gantt-rollup ${state}" style="left: ${x}px; width: ${width}px" data-tooltip="${dates}"></div>`
                : '';
        });
        const x = bar.x + bar.width + 8;
        const end = x + dates.length * ROLLUP_LETTER;
        // over or after a leave they would read as its dates
        const hits_leave = this.busy_ranges(user).some((range) => {
            const from = this.x_of(range.from);
            const days = diff(parse(range.to), parse(range.from), 'days') + 1;
            return from < end && from + days * this.day_width > x - 16;
        });
        if (hits_leave) return bars.join('');
        return `${bars.join('')}<span class="gantt-rollup-dates" style="left: ${x}px">${dates}</span>`;
    }

    /** With rows in other dates, also how many there are in all. */
    group_count({ count, total }) {
        if (count == null) return '';
        const shown = this.opts.format_number(count);
        return total == null || count === total
            ? shown
            : this.text('count_of', shown, this.opts.format_number(total));
    }

    /** For phones, where the group's name covers the leave of today. */
    away_html(user) {
        const today = this.opts.today();
        return this.busy_ranges(user).some(
            ({ from, to }) => from <= today && to >= today,
        )
            ? `<span class="gantt-away">${this.note_list_html([
                  ['warning', this.text('on_leave_today')],
              ])}</span>`
            : '';
    }

    /** The leave of a group's user. */
    busy_ranges(user) {
        return this.opts.get_calendar?.()?.busy?.[user] || [];
    }

    user_busy_html(user) {
        return this.busy_ranges(user)
            .map((range) => {
                const label = this.text('on_leave_band', range.label || '');
                const dates = this.format_days(range.from, range.to);
                return `<div class="gantt-busy-band" style="${this.days_style(
                    range,
                )}" data-tooltip="${esc(`${label} · ${dates}`)}"><span class="ellipsis">${esc(
                    label,
                )}</span></div>`;
            })
            .join('');
    }

    more_row_html({ text }) {
        return `
			<div class="gantt-row gantt-more-row">
				<div class="gantt-name">
					<span class="gantt-more-left ellipsis">${esc(text)}</span>
					${this.button_html({
                        label: this.text('filter'),
                        size: 'xs',
                        variant: 'outline',
                        css_class: 'gantt-filter',
                    })}
				</div>
				<div class="gantt-lane" style="width: ${this.width}px"></div>
			</div>`;
    }

    /** `group` is the key of the group the row is in; "" for the group of no value. */
    row_html(task, group = null) {
        const preview = this.preview?.get(String(task.id));
        const saved = task;
        if (!preview?.pushed) task = this.shown(task);
        const bar = this.bar_of(task);
        const shown = this.clip(bar);
        const id = esc(String(task.id));
        const title = esc(task.name);
        const spoken = [
            task.name,
            this.format_range(task.start, task.end, task.point),
            task.status,
            task.progress ? `${Math.round(task.progress)}%` : '',
            ...this.notes_of(this.shown(task)).map(([, text]) => text),
            ...this.clash_notes(task).map(([, text]) => text),
        ];
        const aria_label = esc(spoken.filter(Boolean).join(', '));
        const { done } = task;
        const muted = done || task.stopped ? 'muted' : '';
        const name = `
			<button type="button" class="gantt-name ${muted}" data-id="${id}">
				<span class="ellipsis">${title}</span>${this.cells_html(task)}
			</button>`;
        const custom_class = esc(
            [
                task.custom_class,
                ...this.state_classes(task),
                preview?.pushed && 'leaving',
            ]
                .filter(Boolean)
                .join(' '),
        );
        const editable = task.editable && this.opts.on_change ? 'editable' : '';
        const can_resize = editable && task.resizable && shown.width >= 30;
        const handle = (mode) =>
            `<span class="gantt-handle" data-mode="${mode}"></span>`;
        const progress_end =
            bar.x + (bar.width * Math.min(100, task.progress)) / 100;
        const progress = ((progress_end - shown.x) / shown.width) * 100;
        const marker = task.point
            ? `<div class="gantt-point ${custom_class} ${editable}" role="button" tabindex="0" data-id="${id}" aria-label="${aria_label}" style="left: ${bar.x}px"></div>`
            : `<div class="gantt-bar ${custom_class} ${editable}" role="button" tabindex="0" data-id="${id}" aria-label="${aria_label}" style="left: ${
                  shown.x
              }px; width: ${shown.width}px" ${shown.width ? '' : 'hidden'}>
					${can_resize && !this.has_no_end(task) && !this.has_bad_dates(task) && bar.x >= 0 ? handle('start') : ''}
					${can_resize && bar.x + bar.width <= this.width ? handle('end') : ''}
					${this.busy_bands([...(task.busy || []), ...(task.off || [])], shown.x)}
					${
                        done && shown.width >= 24
                            ? `<span class="gantt-bar-check">${this.icon_html(
                                  'check',
                                  'xs',
                              )}</span>`
                            : ''
                    }
					${
                        progress > 0
                            ? `<div class="gantt-bar-progress" style="width: ${Math.min(
                                  100,
                                  progress,
                              )}%"></div>`
                            : ''
                    }
				</div>`;
        const label_x = this.label_x(task, this.bar_of(this.shown(task)));
        return `
			<div class="gantt-row ${group === null ? '' : 'in-group'} ${
                String(task.id) === this.selected_id ? 'selected' : ''
            }" data-id="${id}" data-row-group="${esc(group ?? '')}">
				${name}
				<div class="gantt-lane" style="width: ${this.width}px">
					${this.ghost_html(task)}
					${this.preview_html(saved, preview)}
					${marker}
					<span class="gantt-label ${muted}" style="left: ${label_x}px">${
                        task.state === 'stopped'
                            ? `<s><bdi>${title}</bdi></s>`
                            : `<bdi>${title}</bdi>`
                    }${this.notes_html(task)}</span>
					<button type="button" class="gantt-edge" data-id="${id}" hidden></button>
				</div>
			</div>`;
    }

    state_classes({ tone, state }) {
        return [tone && `tone-${tone}`, state && `state-${state}`].filter(
            Boolean,
        );
    }

    /** Where the bar was at the compared date, dashed. */
    ghost_html(task) {
        const was = task.change?.was;
        if (!was?.start) return '';
        return this.dashed_html({
            ...task,
            start: was.start,
            end: was.end || was.start,
        });
    }

    dashed_html(task, kind = '') {
        const bar = this.bar_of(task);
        if (task.point)
            return `<div class="gantt-ghost-point ${kind}" style="left: ${bar.x}px"></div>`;
        const { x, width } = this.clip(bar);
        if (!width) return '';
        return `<div class="gantt-ghost ${kind}" style="left: ${x}px; width: ${width}px"></div>`;
    }

    /** Dashed, where a pushed row would go, or where an edited row was. */
    preview_html(task, preview) {
        if (!preview) return '';
        return preview.pushed
            ? this.dashed_html(this.shown(task), 'pushed')
            : this.dashed_html(task);
    }

    note_list_html(notes) {
        return notes
            .map(
                ([kind, text]) =>
                    `<span class="gantt-note ${kind}"> · <bdi>${esc(text)}</bdi></span>`,
            )
            .join('');
    }

    late_of({ late_days, overdue, waits_for_late }) {
        if (late_days > 0) return [['late', this.text('days_late', late_days)]];
        if (overdue) return [['late', this.text('late')]];
        if (waits_for_late) {
            return [
                [
                    'warning',
                    this.text(
                        'waits_for',
                        waits_for_late.full_name || waits_for_late.name,
                    ),
                ],
            ];
        }
        return [];
    }

    late_html(task) {
        return this.note_list_html([
            ...this.late_of(task),
            ...this.late_status(task),
        ]);
    }

    /** What happens with a late row, for where its status does not show. */
    late_status(task) {
        return task.state === 'late' && task.late_status
            ? [['', task.late_status]]
            : [];
    }

    /** What is wrong with a row's dates as they are, as [kind, text]. */
    clash_notes(task) {
        // a row that a move pushes is judged where it goes
        task = this.shown(task);
        if (['done', 'stopped'].includes(task.state) || !task.start) return [];
        const notes = this.order_notes(task);
        if (this.clashing.has(String(task.id)))
            notes.push(
                ...this.clashes_of(
                    task,
                    task.start,
                    task_end(task),
                    [],
                    this.hidden_tasks,
                ),
            );
        return notes;
    }

    /** That a row starts before one it waits for ends, or ends after one that waits for it starts. */
    order_notes(task) {
        if (['done', 'stopped'].includes(task.state) || !task.start) return [];
        const name = (other) => other.full_name || other.name;
        const notes = [];
        const blocker = this.early_blocker(task);
        if (blocker)
            notes.push(['warning', this.text('starts_before', name(blocker))]);
        const early = (this.waiting_rows.get(String(task.id)) || [])
            .map((other) => this.shown(other))
            .find(
                (other) =>
                    !['done', 'stopped'].includes(other.state) &&
                    other.start &&
                    String(this.early_blocker(other)?.id) === String(task.id),
            );
        if (early)
            notes.push([
                'warning',
                this.text('started_before_end', name(early)),
            ]);
        return notes;
    }

    /** The row it starts too early for, unless that is late: then its name shows already. */
    early_blocker(task) {
        return this.blocker_of(task, task.start, task.waits_for_late?.id);
    }

    /** The row it waits for that ends after this start; `without` is the ID of one to skip. */
    blocker_of(task, start, without) {
        const day = (date) =>
            String(date).slice(0, this.opts.datetime ? 16 : 10);
        for (const id of task.depends_on || []) {
            if ([task.id, without].map(String).includes(String(id))) continue;
            const found = this.find_task(id);
            const other = found && this.shown(found);
            if (!other || !task_end(other)) continue;
            if (['done', 'stopped'].includes(other.state)) continue;
            if (this.overlaps(day(task_end(other)), day(start))) return other;
        }
        return null;
    }

    keep_tasks(tasks) {
        this.all_tasks = tasks;
        this.tasks_by_id = new Map(
            tasks.map((task) => [String(task.id), task]),
        );
        this.hidden_tasks = (this.opts.hidden_tasks?.() || []).filter(
            (task) => !this.tasks_by_id.has(String(task.id)),
        );
        // by the ID of the one they wait for
        this.waiting_rows = new Map();
        for (const task of [...tasks, ...this.hidden_tasks]) {
            for (const id of task.depends_on || []) {
                const key = String(id);
                if (!this.waiting_rows.has(key)) this.waiting_rows.set(key, []);
                this.waiting_rows.get(key).push(task);
            }
        }
    }

    find_task(id) {
        return (
            this.tasks_by_id.get(String(id)) ||
            this.hidden_tasks.find((task) => String(task.id) === String(id)) ||
            this.opts.find_task?.(id) ||
            null
        );
    }

    /** The IDs of the rows that overlap another one with the same resource, or break the order. */
    find_clashes() {
        const clashing = new Set();
        const tasks = [...this.all_tasks, ...this.hidden_tasks].map((task) =>
            this.shown(task),
        );
        for (const task of tasks) {
            if (!task.depends_on?.length || !task.start) continue;
            if (['done', 'stopped'].includes(task.state)) continue;
            const blocker = this.early_blocker(task);
            if (!blocker) continue;
            clashing.add(String(blocker.id)).add(String(task.id));
        }
        const { resource } = this.opts;
        if (!resource) return clashing;
        const day = (date) =>
            String(date).slice(0, this.opts.datetime ? 16 : 10);
        const latest = new Map();
        const rows = tasks
            .filter(
                (task) =>
                    task.start &&
                    task.values?.[resource] &&
                    !['done', 'stopped'].includes(task.state) &&
                    !this.has_bad_dates(task),
            )
            .sort((a, b) => parse(a.start) - parse(b.start));
        for (const task of rows) {
            const value = task.values[resource];
            const before = latest.get(value);
            if (
                before &&
                this.overlaps(day(this.busy_until(before)), day(task.start)) &&
                this.overlaps(day(this.busy_until(task)), day(before.start))
            ) {
                clashing.add(String(before.id)).add(String(task.id));
            }
            if (
                !before ||
                is_before(
                    parse(this.busy_until(before)),
                    parse(this.busy_until(task)),
                )
            )
                latest.set(value, task);
        }
        return clashing;
    }

    notes_html(task) {
        // as a move would leave it, also for a row it pushes
        const shown = this.shown(task);
        const notes = [...this.notes_of(shown), ...this.clash_notes(task)];
        notes.splice(this.late_of(shown).length, 0, ...this.late_status(shown));
        if (task.stopped) notes.unshift(['', task.stopped]);
        return this.note_list_html(notes);
    }

    /** The first word of a user's name. */
    first_name(user) {
        return String(this.opts.user_name(user) ?? user).split(' ')[0];
    }

    /** What to know about a row besides its status, as [kind, text]. */
    notes_of(task) {
        const notes = this.late_of(task);
        if (this.has_bad_dates(task))
            notes.push(['warning', this.text('end_before_start')]);
        else if (this.has_no_end(task))
            notes.push(['warning', this.text('no_end_date')]);
        notes.push(...(task.notes || []));
        const change = task.change;
        if (change?.added) notes.push(['added', this.text('new')]);
        else if (change) {
            notes.push([
                change.shift > 0 ? 'warning' : 'moved',
                this.change_text(change),
            ]);
        }
        const leave = task.busy?.[0];
        if (leave) {
            const who = this.first_name(leave.user);
            const days = this.format_days(leave.from, leave.to);
            const more = task.busy.length - 1;
            notes.push([
                'warning',
                more
                    ? this.text('on_leave_more', who, days, more)
                    : this.text('on_leave', who, days),
            ]);
        }
        // leave of the row's own person
        for (const { from, to, label } of task.off || []) {
            if (label)
                notes.push([
                    'warning',
                    this.text('on_leave_days', this.format_days(from, to)),
                ]);
        }
        return notes;
    }

    /** Without `by`, it is the user's own last move. */
    change_text({ shift, by }) {
        if (!by) {
            if (!shift) return this.text('moved');
            return shift > 0
                ? this.text('days_later', shift)
                : this.text('days_earlier', -shift);
        }
        const who = this.first_name(by);
        if (!shift) return this.text('moved_by', who);
        return shift > 0
            ? this.text('days_later_by', shift, who)
            : this.text('days_earlier_by', -shift, who);
    }

    /** The dates that show: without the names, and without what `get_covered_width` covers. */
    view_width() {
        const name_width =
            this.wrapper.querySelector('.gantt-name-head')?.offsetWidth || 0;
        return (
            this.wrapper.clientWidth -
            name_width -
            (this.opts.get_covered_width?.() || 0)
        );
    }

    /** Where on the screen the dates that show start and end. */
    dates_box() {
        const { right } = this.wrapper.getBoundingClientRect();
        const end = right - (this.opts.get_covered_width?.() || 0);
        return { start: end - this.view_width(), end };
    }

    on_scroll() {
        if (this.scroll_frame) return;
        this.scroll_frame = requestAnimationFrame(() => {
            this.scroll_frame = null;
            if (this.is_hidden || !this.origin) return;
            this.draw_rows();
            this.draw_scale();
            const left = this.wrapper.scrollLeft;
            for (const el of this.upper_labels) {
                const x = Number(el.dataset.x);
                const width = Number(el.dataset.width);
                const room = Math.max(UPPER_LABEL_ROOM, el.offsetWidth);
                el.style.left =
                    Math.max(x, Math.min(left, x + width - room)) + 'px';
            }
            this.update_edges();
            const { last } = this.rows_on_screen();
            if (last + ROW_BUFFER >= this.rows.length) this.opts.on_end?.();
        });
        clearTimeout(this.visible_timer);
        this.visible_timer = setTimeout(() => {
            this.report_visible();
            this.update_rows_hint();
        }, 150);
    }

    /** When no row on screen has a bar in the dates on screen: a button to the rows that do. */
    update_rows_hint() {
        const has_bar = this.bar_in_view();
        const { first, last } = this.rows_on_screen(true);
        const above = [];
        const below = [];
        if (this.origin && !this.rows.slice(first, last).some(has_bar)) {
            this.rows.forEach((row, index) => {
                if (has_bar(row)) (index < first ? above : below).push(index);
            });
        }
        const indexes = below.length ? below : above;
        this.rows_hint.hidden = !indexes.length;
        if (!indexes.length) return;
        this.rows_hint_index = indexes[0];
        const label =
            indexes.length === 1
                ? this.text('one_row_here')
                : this.text('rows_here', indexes.length);
        this.dress_button(this.rows_hint, {
            variant: 'outline',
            css_class: 'gantt-rows-hint',
            label,
            icon: below.length ? 'arrow-down' : 'arrow-up',
        });
    }

    update_edges() {
        const left = this.wrapper.scrollLeft;
        const right = left + this.view_width();
        const has_room = right - left >= MIN_CHIP_ROOM;
        for (const edge of this.edges) {
            const { el, label, task, bar, dates } = edge;
            // a cut part of a group's dates would read as another time
            if (dates) {
                dates.hidden = edge.x < left;
                continue;
            }
            if (this.drag?.task === task) continue;
            const side =
                bar.x + bar.width < left + 4
                    ? 'left'
                    : bar.x > right - (this.is_phone() ? 60 : 4)
                      ? 'right'
                      : null;
            if (!side && el === document.activeElement)
                el.closest('.gantt-row')
                    .querySelector('.gantt-bar, .gantt-point')
                    .focus({ preventScroll: true });
            el.hidden = !side || !has_room;
            label.hidden = !!side;
            if (!side) {
                this.place_label(edge, left, right);
                continue;
            }
            if (edge.side !== side) {
                edge.side = side;
                el.dataset.side = side;
                const at_end =
                    side === 'left' && !task.point && !this.has_bad_dates(task);
                const shown = this.shown(task);
                const date = at_end ? task_end(shown) : shown.start;
                const when =
                    this.zoom === 'Hour'
                        ? this.format(date)
                        : this.format_days(date, date);
                // a phone has no name column: the chip is the row's only name
                const name = this.is_phone()
                    ? `<span class="ellipsis">${esc(task.name)}</span> · `
                    : '';
                const text = name + esc(when) + this.late_html(shown);
                el.innerHTML = side === 'left' ? `‹ ${text}` : `${text} ›`;
            }
            el.style.left = (side === 'left' ? left + 6 : right - 6) + 'px';
            // not over the names
            el.style.maxWidth = right - left - 24 + 'px';
        }
    }

    /** A long bar whose end is off screen, or any long bar on a phone, shows its name inside. */
    place_label(edge, left, right) {
        const { label, task, bar } = edge;
        if (task.point) return;
        const from = Math.max(bar.x, left);
        const room = Math.min(bar.x + bar.width, right) - from;
        // a phone has no name column, so even a short visible part carries the name
        const fits = room >= (this.is_phone() ? 60 : 140);
        const after = right - bar.x - bar.width;
        const inside = fits && after < 160 && after < room;
        label.classList.toggle('inside', inside);
        // after the check mark of a done row
        const start = Math.max(from + 8, bar.x + (task.done ? 22 : 8));
        label.style.left = (inside ? start : edge.label_x) + 'px';
        if (inside) label.style.maxWidth = from + room - start - 8 + 'px';
        else label.style.removeProperty('max-width');
    }

    is_phone() {
        return window.matchMedia(PHONE).matches;
    }

    format(value) {
        const date = parse(value);
        if (!is_valid(date)) return '';
        const options = this.date_options(date);
        return this.formatter(this.with_year(options, date)).format(date);
    }

    /** Whole days, as leave and holidays are: no times even on a timeline of times. */
    format_days(from, to) {
        return this.format_between(from, to, DAY);
    }

    format_range(start, end, point) {
        if (point) return this.format(start);
        return this.format_between(
            start,
            end,
            this.date_options(parse(start), parse(end)),
        );
    }

    /** Dates all at midnight are days someone picked: their 00:00 says nothing, except on hours. */
    date_options(...dates) {
        const has_times =
            this.zoom === 'Hour' ||
            dates.some((date) => +date !== +start_of(date, 'day'));
        return this.opts.datetime && has_times ? { ...DAY, ...TIME } : DAY;
    }

    format_between(start, end, options) {
        const [from, to] = [parse(start), parse(end)];
        if (!is_valid(from) || !is_valid(to))
            return this.format(is_valid(from) ? start : end);
        const format = this.formatter(this.with_year(options, from, to));
        if (is_same(from, to)) return format.format(from);
        // not for a browser to put in order
        if (is_before(to, from)) {
            return this.text('date_to', format.format(from), format.format(to));
        }
        return format.formatRange(from, to);
    }

    /** Whether something that ends then is still going on at a start. */
    overlaps(end, start) {
        return this.opts.datetime
            ? is_after(parse(end), parse(start))
            : !is_before(parse(end), parse(start), 'day');
    }

    get step_minutes() {
        return this.opts.datetime && this.zoom === 'Hour'
            ? 30
            : MINUTES_PER_DAY;
    }

    on_pointerdown(e) {
        this.suppress_click = false;
        this.closed_add_menu = this.add_menu_closing;
        // a finger always moves a little, and one that scrolls doesn't click
        this.pressed_at =
            e.pointerType === 'touch' ? null : [e.clientX, e.clientY];
        // a finger on a bar scrolls the timeline, it doesn't drag
        if (e.button !== 0 || e.pointerType === 'touch') return;
        if (this.drag) return this.cancel_drag();
        const el = e.target.closest(
            '.gantt-bar.editable, .gantt-point.editable',
        );
        const locked = !el && e.target.closest('.gantt-bar, .gantt-point');
        if (locked) this.watch_locked_drag(e, this.task_of(locked));
        if (!el) return;
        const task = this.task_of(el);
        const is_held =
            this.held_preview &&
            String(this.held_preview[0].id) === String(task.id);
        this.drag = {
            el,
            task,
            // from the dates it shows, also when they are not saved
            from: is_held ? this.edited : task,
            is_held,
            pointer_id: e.pointerId,
            mode: e.target.closest('.gantt-handle')?.dataset.mode || 'move',
            x0: e.clientX,
            x: e.clientX,
            scroll0: this.wrapper.scrollLeft,
            delta: 0,
            moved: false,
            label: el.parentElement.querySelector('.gantt-label'),
            is_own: !this.opts.tasks.includes(task),
        };
        el.setPointerCapture(e.pointerId);
        el.addEventListener('pointermove', this.on_pointermove);
        el.addEventListener('pointerup', this.on_pointerup);
        el.addEventListener('pointercancel', this.cancel_drag);
        document.addEventListener('keydown', this.on_drag_key, true);
        // it reaches the document also when the bar is gone
        document.addEventListener('lostpointercapture', this.on_capture_lost);
    }

    on_pointermove = (e) => {
        const drag = this.drag;
        if (!drag || (!drag.moved && Math.abs(e.clientX - drag.x0) < 4)) return;
        drag.x = e.clientX;
        drag.moved = true;
        this.wrapper.classList.add('dragging');
        this.move_drag();
        if (!this.edge_frame) this.scroll_at_edge();
    };

    /** Scrolls on while a bar is held at the side it was dragged to. */
    scroll_at_edge = (now) => {
        const { drag } = this;
        this.edge_frame = null;
        if (!drag?.moved) return;
        const { start, end } = this.dates_box();
        const in_zone = drag.x > end - EDGE_ZONE || drag.x < start + EDGE_ZONE;
        if (!in_zone) drag.left_edge = true;
        // a bar taken at the side does not run away: the pointer has to pass the side itself
        const pressed_there =
            drag.x0 > end - EDGE_ZONE || drag.x0 < start + EDGE_ZONE;
        const zone = pressed_there && !drag.left_edge ? 0 : EDGE_ZONE;
        const right = drag.x > drag.x0 ? drag.x - (end - zone) : 0;
        const left = drag.x < drag.x0 ? start + zone - drag.x : 0;
        const depth = Math.max(right, left);
        const way = right > 0 ? 1 : -1;
        if (depth <= 0 || this.is_shortest(drag, way)) {
            drag.edge_since = null;
            return;
        }
        drag.edge_since ||= now;
        const time = now && drag.edge_time ? now - drag.edge_time : 0;
        drag.edge_time = now;
        // slow at first, so that a bar held for a moment stays near
        const speed =
            EDGE_SPEED * Math.min(1, (now - drag.edge_since) / 1000 || 0);
        // whole pixels: a part of one is lost
        drag.edge_rest = (drag.edge_rest || 0) + Math.min(time, 50) * speed;
        const step = Math.floor(drag.edge_rest);
        drag.edge_rest -= step;
        if (step) {
            this.wrapper.scrollLeft += way * step;
            this.move_drag();
        }
        this.edge_frame = requestAnimationFrame(this.scroll_at_edge);
    };

    /** Whether a resize this way can't make the bar shorter. */
    is_shortest(drag, way) {
        if (drag.mode === 'move' || way !== (drag.mode === 'end' ? -1 : 1))
            return false;
        const { start, end } = this.dragged_dates(drag);
        const shortest = this.shortest(drag.from);
        return diff(parse(end), parse(start), 'minutes') <= shortest;
    }

    /** The minutes a resize leaves at least; whole days have their last day besides. */
    shortest(task) {
        return this.has_whole_days(task) ? 0 : 30;
    }

    /** Days off that load while a bar is held can change its dates. */
    load_days_passed(drag) {
        // one request at a time, as a held bar passes many days
        if (drag.is_loading || drag.loaded_for === drag.delta) return;
        drag.loaded_for = drag.delta;
        const loading = this.load_dragged_calendar(drag);
        if (!loading?.then) return;
        drag.is_loading = true;
        const go_on = () => {
            drag.is_loading = false;
            if (this.drag === drag) this.move_drag();
        };
        // a failed load is handled again when the bar is dropped
        loading.then(go_on, go_on);
    }

    /** Draws the bar where the pointer is: the pointer or the timeline under it moved. */
    move_drag() {
        const drag = this.drag;
        const moved = drag.x - drag.x0 + this.wrapper.scrollLeft - drag.scroll0;
        const step_width =
            (this.day_width * this.step_minutes) / MINUTES_PER_DAY;
        drag.delta = Math.round(moved / step_width) * this.step_minutes;
        this.load_days_passed(drag);
        // a held preview shows the saved dates already
        if (!drag.ghost && !drag.is_held) {
            drag.ghost = document.createElement('div');
            drag.ghost.innerHTML = this.dashed_html(drag.task);
            drag.el.before(drag.ghost);
        }
        const { start, end } = this.dragged_dates(drag);
        const bar = this.bar_of({ ...drag.task, start, end });
        const shown = drag.task.point ? bar : this.clip(bar);
        drag.el.style.left = shown.x + 'px';
        if (!drag.task.point) drag.el.style.width = shown.width + 'px';
        drag.label.hidden = false;
        drag.label.classList.add('dragged');
        drag.label.classList.remove('inside');
        drag.label.style.left = this.label_x(drag.task, bar) + 'px';
        const dates = this.format_range(start, end, drag.task.point);
        const at = this.at(drag.task, start, end);
        drag.el.classList.remove(
            ...this.state_classes(drag.shown || drag.from),
        );
        drag.el.classList.add(...this.state_classes(at));
        drag.shown = at;
        // the days off stay on their dates
        for (const el of drag.el.querySelectorAll('.gantt-busy')) el.remove();
        if (!drag.task.point)
            drag.el.insertAdjacentHTML(
                'beforeend',
                this.busy_bands(
                    [...(at.busy || []), ...(at.off || [])],
                    shown.x,
                ),
            );
        if (drag.mode === 'end') at.no_end = false;
        drag.notes = [
            ...this.check_move(drag.task, start, end),
            ...this.notes_of({ ...at, change: null }),
        ];
        drag.label.innerHTML =
            `<bdi>${esc(drag.task.name)}</bdi> · <bdi>${esc(dates)}</bdi>` +
            this.note_list_html(
                drag.notes.map(([kind, text]) => [
                    kind === 'moved' ? 'warning' : kind,
                    text,
                ]),
            );
        this.draw_preview(drag.task, start, end);
        this.keep_label_on_screen(drag.label, bar);
        // a note of two lines in the last row
        drag.label.style.marginTop = '';
        const below =
            drag.label.getBoundingClientRect().bottom -
            this.wrapper.getBoundingClientRect().top -
            this.wrapper.clientHeight;
        if (below > 0) drag.label.style.marginTop = -below + 'px';
    }

    /** Puts a label that would run past the right edge before its bar, and inside the view. */
    keep_label_on_screen(label, bar) {
        const left = this.wrapper.scrollLeft + 8;
        const right = this.wrapper.scrollLeft + this.view_width() - 8;
        label.style.maxWidth = right - left + 'px';
        const x = Number.parseFloat(label.style.left);
        const width = label.offsetWidth;
        if (x + width <= right) return;
        const before = bar.x - 8 - left;
        if (before >= width)
            return (label.style.left = bar.x - width - 8 + 'px');
        // no side has room to read it: over the bar
        if (Math.max(before, right - x) < MIN_LABEL_ROOM)
            return (label.style.left = left + 'px');
        // over its own bar it hides where the bar is: cut short on the side with more room
        if (before > right - x) {
            label.style.left = left + 'px';
            label.style.maxWidth = before + 'px';
        } else {
            label.style.maxWidth = right - x + 'px';
        }
    }

    /** A warning when other rows hold the same `resource` in these dates. */
    clashes_of(
        task,
        start,
        end,
        without = [],
        others = this.opts.other_tasks?.(task) || [],
    ) {
        const { resource } = this.opts;
        const value = resource && task.values?.[resource];
        if (!value) return [];
        const digits = this.opts.datetime ? 16 : 10;
        const day = (date) => String(date).slice(0, digits);
        const skip = new Set([String(task.id), ...without]);
        const until = this.busy_until({
            start,
            end,
            point: task.point,
            whole_days: task.whole_days,
            no_end: this.has_no_end(task),
        });
        const clashes = [];
        for (const row of [
            ...this.all_tasks,
            ...this.hidden_tasks,
            ...others,
        ]) {
            const id = String(row.id);
            if (skip.has(id)) continue;
            skip.add(id);
            if (row.values?.[resource] !== value) continue;
            const other = this.shown(row);
            if (
                other.start &&
                !this.has_bad_dates(other) &&
                !['done', 'stopped'].includes(other.state) &&
                this.overlaps(day(until), day(other.start)) &&
                this.overlaps(day(this.busy_until(other)), day(start))
            )
                clashes.push(other);
        }
        if (!clashes.length) return [];
        const name = clashes[0].full_name || clashes[0].name;
        return [
            [
                'warning',
                clashes.length > 1
                    ? this.text('clashes_with_more', name, clashes.length - 1)
                    : this.text('clashes_with', name),
            ],
        ];
    }

    /** Warnings for a move to these dates, as [kind, text]; the move still saves. */
    check_move(task, start, end) {
        return this.without_preview(() => this.move_notes(task, start, end));
    }

    /** With every row at its saved dates. */
    without_preview(get) {
        const { preview } = this;
        this.preview = null;
        try {
            return get();
        } finally {
            this.preview = preview;
        }
    }

    /** The first of its new dates that is a day off, unless it runs over those, as a leave does. */
    new_day_off(task, start, end) {
        if (!this.opts.keep_working_days) return null;
        const days = (from, to) => [
            from && format_date(parse(from), DATE),
            to && this.last_day(task, from, to),
        ];
        const saved = days(task.start, task_end(task));
        const own = this.own_off(task);
        // the row's own notes name this leave
        const on_leave = (date) =>
            this.at(task, start, end).off?.some(
                ({ from, to, label }) => label && from <= date && date <= to,
            );
        return days(start, end).find(
            (date, i) =>
                date &&
                date !== saved[i] &&
                this.is_off(date, own) &&
                !on_leave(date),
        );
    }

    /** The day it ends on: one that ends at 00:00 does not touch that day. */
    last_day(task, start, end) {
        const last = parse(end);
        const at_midnight =
            !this.has_whole_days({ ...task, start, end }) &&
            start &&
            last > parse(start) &&
            is_same(last, start_of(last, 'day'));
        return format_date(at_midnight ? add_minutes(last, -1) : last, DATE);
    }

    move_notes(task, start, end) {
        const day = (value) =>
            this.opts.datetime
                ? String(value).slice(0, 16)
                : String(value).slice(0, 10);
        const [from, to] = [day(start), day(end)];
        const ends_after = (a, b) => this.overlaps(day(a), day(b));
        const notes = [];
        const blocker = this.blocker_of(task, from);
        if (blocker)
            notes.push([
                'late',
                this.text('starts_before', blocker.full_name || blocker.name),
            ]);
        const pushed = [...this.preview_of(task, start, end)].slice(1);
        const pushed_ids = pushed.map(([id]) => id);
        const waiting = this.waiting_rows
            .get(String(task.id))
            ?.find(
                (other) =>
                    String(other.id) !== String(task.id) &&
                    !pushed_ids.includes(String(other.id)) &&
                    !['done', 'stopped'].includes(other.state) &&
                    other.start &&
                    ends_after(to, other.start),
            );
        if (waiting)
            notes.push([
                'late',
                this.text('ends_after', waiting.full_name || waiting.name),
            ]);
        notes.push(...this.clashes_of(task, from, to, pushed_ids));
        const day_off = this.new_day_off(task, start, end);
        if (day_off)
            notes.push([
                'warning',
                this.text('day_off', this.format_days(day_off, day_off)),
            ]);
        if (pushed.length === 1) {
            const [[id, dates]] = pushed;
            const other = this.find_task(id);
            notes.push([
                'moved',
                this.text(
                    'moves_to',
                    other.full_name || other.name,
                    this.format(dates.start),
                ),
            ]);
        } else if (pushed.length)
            notes.push(['moved', this.text('moves_rows', pushed.length)]);
        return notes;
    }

    /** The rows a save moves after this end, as the app's `moves_waiting` rule says. */
    pushed_by(task, end) {
        const moves = this.opts.moves_waiting;
        if (!moves) return [];
        return [...this.all_tasks, ...this.hidden_tasks].filter(
            (other) =>
                other.depends_on?.some(
                    (id) => String(id) === String(task.id),
                ) &&
                other.start &&
                is_before(parse(other.start), parse(end)) &&
                moves(other.values, task.values),
        );
    }

    /** Shows a row at unsaved dates and where the rows it pushes would go; no task clears it. */
    set_preview(task, start, end) {
        this.held_preview = task ? [task, start, end] : null;
        this.preview_waiting = Boolean(this.drag);
        if (!this.drag) this.draw_preview(task, start, end);
    }

    /** The held preview for the rows as they are now. */
    refresh_preview() {
        if (!this.held_preview) return;
        const [held, start, end] = this.held_preview;
        const id = String(held.id);
        const task =
            this.all_tasks.find((other) => String(other.id) === id) || held;
        this.held_preview = [task, start, end];
        // the same dates can say something else now
        this.preview_key = null;
        this.fill_preview(task, start, end);
    }

    /** Whether the preview is another one now. */
    fill_preview(task, start, end) {
        const preview = task ? this.preview_of(task, start, end) : null;
        const edited = task && this.at(task, start, end);
        const key =
            preview &&
            JSON.stringify([
                ...preview,
                edited.name,
                edited.state,
                edited.tone,
                edited.notes,
            ]);
        if (key === this.preview_key) return false;
        this.preview = preview;
        this.preview_key = key;
        this.judged = new Map();
        const { resource } = this.opts;
        this.preview_resources = new Set(
            [...(preview?.keys() || [])]
                .map((id) => this.find_task(id)?.values?.[resource])
                .filter(Boolean),
        );
        // with those it waits for and those that wait for it
        this.preview_links = new Set(
            [...(preview?.keys() || [])].flatMap((id) => [
                id,
                ...(this.find_task(id)?.depends_on || []).map(String),
                ...(this.waiting_rows.get(id) || []).map((other) =>
                    String(other.id),
                ),
            ]),
        );
        this.edited = edited;
        return true;
    }

    draw_preview(task, start, end) {
        const ids = new Set(this.preview && this.preview_links);
        // those that clash with them
        const near = new Set(this.preview_resources);
        if (!this.fill_preview(task, start, end)) return;
        this.clashing = this.find_clashes();
        for (const id of this.preview_links) ids.add(id);
        for (const value of this.preview_resources) near.add(value);
        const stale = [];
        for (const [index, { el }] of this.drawn) {
            const { type, task: row_task } = this.rows[index];
            // a group's bar covers the new dates too
            const changes =
                type === 'group' ||
                (row_task &&
                    (ids.has(String(row_task.id)) ||
                        near.has(row_task.values?.[this.opts.resource])));
            if (
                !changes ||
                (this.drag && el.contains(this.drag.el)) ||
                // a key press goes on from it
                (type === 'group' && el.contains(document.activeElement))
            )
                continue;
            stale.push(el);
            this.drawn.delete(index);
        }
        this.draw_rows([], stale);
        this.draw_arrows();
        this.update_edges();
    }

    /** Each row a save moves goes to a day after the end of the one it waits for, and so on down. */
    preview_of(task, start, end) {
        const first = String(task.id);
        const dates = new Map([[first, { start, end }]]);
        const queue = [{ task, end, by: null }];
        const is_before_itself = (id, step) => {
            for (; step; step = step.by)
                if (String(step.task.id) === id) return true;
            return false;
        };
        while (queue.length) {
            const step = queue.shift();
            const from_end = step.end;
            for (const other of this.pushed_by(step.task, from_end)) {
                const id = String(other.id);
                if (id === first) continue;
                const known = dates.get(id);
                // the latest of those it waits for counts; a circle goes around once
                if (
                    known &&
                    (!is_before(
                        parse(known.start),
                        add_days(parse(from_end), 1),
                    ) ||
                        is_before_itself(id, step))
                )
                    continue;
                const pattern =
                    String(other.start).length > 10 ? DATETIME : DATE;
                const days = diff(
                    parse(task_end(other).slice(0, 10)),
                    parse(other.start.slice(0, 10)),
                    'days',
                );
                const new_start = add_days(parse(from_end), 1);
                const new_end = add_days(new_start, days);
                // a row with no end keeps none
                const no_end = this.has_no_end(other);
                dates.set(id, {
                    start: format_date(new_start, pattern),
                    ...(no_end
                        ? { no_end }
                        : { end: format_date(new_end, pattern) }),
                    pushed: true,
                });
                queue.push({
                    task: other,
                    end: format_date(new_end, pattern),
                    by: step,
                });
            }
        }
        return dates;
    }

    /** A row at the dates the preview gives it. */
    shown(task) {
        const id = String(task.id);
        const dates = this.preview?.get(id);
        if (!dates) {
            // the move can end what it waits for
            if (!this.preview?.has(String(task.waits_for_late?.id)))
                return task;
            if (!this.judged.has(id))
                this.judged.set(id, this.at(task, task.start, task_end(task)));
            return this.judged.get(id);
        }
        if (!dates.pushed) return this.edited;
        dates.task ||= this.at(task, dates.start, dates.end);
        return dates.task;
    }

    /** A row at other dates, with what the app says about it there. */
    at(task, start, end) {
        const at = this.opts.task_at?.(task, start, end);
        if (at) return { ...at, start, end };
        // an end at the start is only where a bar without one is drawn
        const no_end = this.has_no_end(task) && (!end || end === start);
        return { ...task, bad_dates: null, no_end, start, end };
    }

    /** The working days a moved bar keeps; 0 when it moves by plain days. */
    kept_working_days({ from: task, mode, delta }) {
        if (!this.opts.keep_working_days || !delta || mode !== 'move') return 0;
        if (task.point || this.opts.datetime) return 0;
        if (this.has_bad_dates(task)) return 0;
        return (
            this.working_days(task.start, task_end(task), this.own_off(task)) ||
            0
        );
    }

    /** The holidays a moved bar passes decide its dates, and a day off on one of them is told.
     * Returns a promise while they load. */
    load_dragged_calendar(drag) {
        if (!this.opts.keep_working_days) return null;
        const { start, end } = this.dragged_dates(drag);
        const days = [start, end, drag.task.start, task_end(drag.task)]
            .filter(Boolean)
            .map((date) => format_date(parse(date), DATE))
            .sort();
        return this.opts.load_calendar?.(days[0], days.at(-1));
    }

    dragged_dates(drag) {
        const { from: task, mode, delta } = drag;
        const pattern = this.opts.datetime ? DATETIME : DATE;
        let start = parse(task.start);
        // a bar that ends before it starts is drawn at its start
        let end = parse(
            this.has_bad_dates(task) && mode !== 'move'
                ? task.start
                : task_end(task),
        );
        const working = this.kept_working_days(drag);
        if (working) {
            const own = this.own_off(task);
            const first = this.working_day(
                add_minutes(start, delta),
                Math.sign(delta),
                own,
            );
            return {
                start: first,
                end: this.add_working_days(first, working, own),
            };
        }
        if (mode !== 'end') start = add_minutes(start, delta);
        if (mode !== 'start') end = add_minutes(end, delta);
        const shortest = this.shortest(task);
        if (mode !== 'move' && diff(end, start, 'minutes') < shortest) {
            if (mode === 'start') start = add_minutes(end, -shortest);
            else end = add_minutes(start, shortest);
        }
        return {
            start: format_date(start, pattern),
            end: format_date(end, pattern),
        };
    }

    /** The dates a drag changes: a missing end stays missing unless the end itself is dragged. */
    changed_dates(drag) {
        const { task, from, mode, is_held } = drag;
        const dates = this.dragged_dates(drag);
        // not only from the saved dates: back to those is a change of unsaved ones
        const differs = (a, b, shown) =>
            !is_same(parse(a), parse(b)) ||
            (is_held && !is_same(parse(a), parse(shown)));
        const changed = {};
        if (
            (mode !== 'end' || is_held) &&
            differs(dates.start, task.start, from.start)
        )
            changed.start = dates.start;
        const moves_end =
            mode === 'end' ||
            ((mode === 'move' || is_held) &&
                from.end &&
                !this.has_no_end(from));
        if (
            moves_end &&
            (this.has_no_end(task) ||
                differs(dates.end, task_end(task), task_end(from)))
        )
            changed.end = dates.end;
        return changed;
    }

    end_drag() {
        const drag = this.drag;
        this.drag = null;
        cancelAnimationFrame(this.edge_frame);
        this.edge_frame = null;
        drag.ghost?.remove();
        // a press that moved nothing keeps its rows: the click that follows needs them
        if (drag.moved) this.preview = this.preview_key = null;
        if (drag.moved ? this.held_preview : this.preview_waiting)
            this.draw_preview(...(this.held_preview || []));
        this.preview_waiting = false;
        drag.el.removeEventListener('pointermove', this.on_pointermove);
        drag.el.removeEventListener('pointerup', this.on_pointerup);
        drag.el.removeEventListener('pointercancel', this.cancel_drag);
        document.removeEventListener('keydown', this.on_drag_key, true);
        document.removeEventListener(
            'lostpointercapture',
            this.on_capture_lost,
        );
        this.wrapper.classList.remove('dragging');
        drag.label?.classList.remove('dragged');
        // after the click that ends this press, which needs the same bar
        if (this.render_waiting) {
            setTimeout(() => this.render_waiting && this.render_late());
        }
        return drag;
    }

    on_pointerup = () => {
        const drag = this.end_drag();
        if (!drag.moved) return;
        this.suppress_click = true;
        if (!drag.delta) return this.render_late();
        this.drop(drag);
    };

    /** Waits for the calendar once: a `load_calendar` that always returns a promise would loop. */
    drop(drag, waited = false) {
        const loading = !waited && this.load_dragged_calendar(drag);
        if (loading)
            return loading.then(
                () => !this.destroyed && this.drop(drag, true),
                () => !this.destroyed && this.render_late(),
            );
        // the app can have given new rows during the drag; those of its `get_rows` stay
        if (!drag.is_own) {
            const id = String(drag.task.id);
            drag.task =
                this.opts.tasks.find((task) => String(task.id) === id) ||
                drag.task;
        }
        const dates = this.changed_dates(drag);
        if (!dates.start && !dates.end) return this.render_late();
        const { start, end } = this.dragged_dates(drag);
        const warning = this.check_move(drag.task, start, end)
            .filter(([kind]) => kind !== 'moved')
            .map(([, text]) => text)
            .join(', ');
        // the rows `moves_waiting` pushes, without the dragged one
        const moved = new Map(
            [...this.preview_of(drag.task, start, end)]
                .slice(1)
                .map(([id, row]) => [
                    id,
                    row.end
                        ? { start: row.start, end: row.end }
                        : { start: row.start },
                ]),
        );
        this.opts.on_change(drag.task, dates, warning, moved);
    }

    on_capture_lost = (e) => {
        if (e.pointerId === this.drag?.pointer_id) this.cancel_drag();
    };

    cancel_drag = () => {
        if (!this.drag) return;
        const drag = this.end_drag();
        if (drag.moved) {
            this.suppress_click = true;
            this.render_late();
        }
    };

    on_drag_key = (e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        const { scroll0, edge_time } = this.drag;
        this.cancel_drag();
        // back to where it was before the side scrolled it
        if (edge_time) this.wrapper.scrollLeft = scroll0;
    };

    report_visible() {
        if (!this.opts.on_visible || !this.origin || this.is_hidden) return;
        this.opts.on_visible(this.dates_from(this.wrapper.scrollLeft));
    }

    show_loading(side) {
        this.loading_el.hidden = !side;
        if (!side) return;
        this.loading_el.dataset.side = side;
        this.loading_el.textContent =
            side === 'earlier'
                ? this.text('loading_earlier')
                : this.text('loading_later');
    }

    /** With `rows`, also scrolls down to the bars there: in one scroll, as a second stops the first. */
    scroll_to(
        date,
        where = 'start',
        behavior = 'auto',
        { rows = false, key = null, top = null } = {},
    ) {
        if (!this.origin || this.is_hidden) {
            this.show_waiting = { date, where, rows };
            // drawn before: it scrolls once it shows again
            this.render_waiting = Boolean(this.origin);
            return;
        }
        this.date_waiting = null;
        const view = this.view_width();
        const x = this.x_of(date);
        const left =
            where === 'center'
                ? Math.max(0, x - view / 2)
                : this.start_left(date);
        // the canvas ends too soon for it: again when more dates are drawn
        if (
            left > this.width - view &&
            this.can_reach(format_date(this.time_at(left + view), DATE))
        )
            this.date_waiting = { date, where, rows };
        // `key`: the row picked before a draw stopped the scroll
        if (rows && !key && top === null)
            ({ key, top } = this.place_of_bars(date, rows));
        const index = this.index_by_key.get(key);
        if (index !== undefined) top = this.row_top(index);
        this.set_going(behavior, { date, where, rows, key, top });
        if (top === null) return this.wrapper.scrollTo({ left, behavior });
        this.wrapper.scrollTo({ left, top, behavior });
        this.draw_rows();
    }

    /** The date `scroll_to` takes to show a picked day near the left edge. */
    edge_date(date) {
        const view = this.view_width();
        const start = add_hours(parse(date), this.zoom === 'Hour' ? 7 : 0);
        const minutes =
            ((view * 0.3 - view * 0.03) / this.day_width) * MINUTES_PER_DAY;
        return format_date(add_minutes(start, Math.round(minutes)), DATETIME);
    }

    /** The dates on screen after `scroll_to(date)`. */
    dates_at(date) {
        return this.dates_from(this.start_left(date));
    }

    /** Where `scroll_to(date)` puts the left edge. */
    start_left(date) {
        return Math.max(0, this.x_of(date) - this.view_width() * 0.3);
    }

    dates_from(left) {
        const at = (x) => format_date(this.time_at(x), DATE);
        return { from: at(left), to: at(left + this.view_width()) };
    }

    /** Scrolls to a date; one further away than the canvas has its dates loaded first. */
    show_date(date) {
        if (this.origin && this.is_drawn(date))
            return this.scroll_to(date, 'start', 'smooth');
        const width = this.origin
            ? this.view_width()
            : this.wrapper.clientWidth || innerWidth;
        const days = Math.ceil(width / ZOOMS[this.zoom].day_width);
        this.opts.on_visible?.({
            from: format_date(parse(date), DATE),
            to: format_date(add_days(parse(date), days), DATE),
        });
        if (!this.origin) return this.scroll_to(date);
        this.render({ keep_scroll: true });
        if (this.render_waiting) this.show_waiting = { date, where: 'start' };
        else this.scroll_to(date);
        // its dates are still loading
        if (!this.is_drawn(date) && this.can_reach(date))
            this.date_waiting = { date };
    }

    task_of(el) {
        const id = el?.closest('[data-id]')?.dataset.id;
        return id == null
            ? null
            : this.tasks.find((task) => String(task.id) === id);
    }

    on_click(e) {
        const suppress = this.suppress_click;
        this.suppress_click = false;
        // a key press after a drag that took the click's bar away is no click to drop
        if (suppress && e.detail) return;
        const group = e.target.closest('.gantt-group');
        if (group) return this.opts.on_toggle_group?.(group.dataset.group);
        if (e.target.closest('.gantt-filter')) return this.opts.on_filter?.();
        if (e.target.closest('.gantt-toggle-all'))
            return this.opts.on_toggle_all?.();
        if (e.target.closest('.gantt-more-row, .gantt-group-row')) return;
        const edge = e.target.closest('.gantt-edge');
        if (edge) {
            const task = this.task_of(edge);
            return this.opts.go_to(this.shown(task).start, task);
        }
        const marker = e.target.closest(
            '.gantt-bar, .gantt-point, .gantt-label',
        );
        if (marker) return this.opts.on_select?.(this.task_of(marker));
        const name = e.target.closest('.gantt-name');
        if (name) {
            const task = this.task_of(name);
            // Enter and Space click a button with no click count
            return this.opts.on_select?.(task, {
                keyboard: !e.detail,
                on_show: () => requestAnimationFrame(() => this.reveal(task)),
            });
        }
        const lane = e.target.closest('.gantt-lane');
        if (
            lane &&
            this.opts.on_add &&
            !this.closed_add_menu &&
            !this.was_dragged(e)
        ) {
            this.show_add_menu(e);
        }
    }

    on_pointerover(e) {
        const el = e.target.closest(TOOLTIP_PARTS);
        if (el && el === this.tooltip_el && el.contains(e.relatedTarget))
            return;
        // a scroll by Tab can move something else under the pointer
        if (!el && this.is_tooltip_by_key) return;
        this.hide_tooltip();
        if (!el || this.drag || e.pointerType === 'touch') return;
        this.set_tooltip(el);
        this.place_tooltip(e.clientX);
        this.tooltip.show(false);
    }

    /** A browser takes a bar under the names for one on screen. */
    uncover(el) {
        if (!el.closest('.gantt-lane') || this.drag) return;
        const { left, right } = el.getBoundingClientRect();
        const { start } = this.dates_box();
        if (right < start + 4)
            this.wrapper.scrollLeft += left - start - this.view_width() * 0.3;
    }

    on_focusin(e) {
        const el = e.target.closest(TOOLTIP_PARTS);
        if (!el?.matches(':focus-visible')) return;
        // drawn again, as after a drag: a note that was not there does not come up
        if (this.restoring_focus && !this.restoring_focus.had_tooltip) return;
        if (!this.restoring_focus) this.uncover(el);
        this.hide_tooltip();
        this.set_tooltip(el);
        this.is_tooltip_by_key = true;
        // after the scroll that brings it on screen, which hides the tooltip
        requestAnimationFrame(() => {
            if (this.tooltip_el !== el) return;
            const { left, right } = el.getBoundingClientRect();
            const in_lane = el.closest('.gantt-lane');
            const dates = this.dates_box();
            const start = in_lane ? dates.start : left;
            const end = in_lane ? dates.end : right;
            this.place_tooltip(
                (Math.max(left, start) + Math.min(right, end)) / 2,
            );
            this.tooltip.show(true);
        });
    }

    set_tooltip(el) {
        this.tooltip_el = el;
        this.tooltip.set_text(
            el.dataset.tooltip || this.tooltip_text(this.drawn_task(el)),
            el,
        );
    }

    /** The row as its bar is drawn: a pushed one is still at its old place. */
    drawn_task(el) {
        const task = this.task_of(el);
        const is_pushed = this.preview?.get(String(task.id))?.pushed;
        return is_pushed ? task : this.shown(task);
    }

    tooltip_text(task) {
        const notes = [
            ...this.notes_of(this.shown(task)),
            ...this.clash_notes(task),
        ].map(([, text]) => text);
        const was = task.change?.was;
        const lines = [
            task.name,
            this.format_range(task.start, task.end, task.point),
            was?.start &&
                this.text(
                    'was',
                    this.format_range(
                        was.start,
                        was.end || was.start,
                        task.point,
                    ),
                ),
            [task.status, ...notes].filter(Boolean).join(' · '),
        ];
        return lines.filter(Boolean).join('\n');
    }

    place_tooltip(x) {
        if (!this.tooltip_el) return;
        const { top, height } = this.tooltip_el.getBoundingClientRect();
        Object.assign(this.tooltip_anchor.style, {
            left: x + 'px',
            top: top + 'px',
            height: height + 'px',
        });
    }

    hide_tooltip() {
        this.tooltip.hide();
        this.tooltip_el = null;
        this.is_tooltip_by_key = false;
    }

    /** Says why a bar whose dates can't change does not move. */
    watch_locked_drag(down, task) {
        const on_up = (up) => {
            if (this.destroyed) return;
            if (Math.abs(up.clientX - down.clientX) >= 8)
                this.opts.on_locked_drag?.(task);
        };
        window.addEventListener('pointerup', on_up, { once: true });
    }

    /** Whether the pointer moved between the press and this click, as when dragging a locked bar. */
    was_dragged(e) {
        const [x, y] = this.pressed_at || [e.clientX, e.clientY];
        return Math.hypot(e.clientX - x, e.clientY - y) >= 4;
    }

    on_double_click(e) {
        const part = e.target.closest(
            '.gantt-bar, .gantt-point, .gantt-label, .gantt-name',
        );
        const task = this.task_of(part);
        if (task) this.opts.on_open?.(task);
    }

    on_keydown(e) {
        if (e.key === 'Escape') return this.opts.on_escape?.();
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const task = this.task_of(e.target.closest('.gantt-bar, .gantt-point'));
        if (!task) return;
        // Space scrolls
        e.preventDefault();
        this.opts.on_select?.(task, { keyboard: true });
    }

    /** Scrolls down to the first bar in the dates on screen, when the rows on screen have none
     * and none of them is late: those tell it at the edge. Not past a late row. */
    show_first_bar() {
        const { first, last } = this.rows_on_screen(true);
        const is_late = ({ task }) => task?.state === 'late';
        if (this.rows.slice(first, last).some(is_late)) return;
        const bar = this.bars_index();
        if (bar === undefined) return;
        const late = this.rows.slice(last, bar).findIndex(is_late);
        this.scroll_to_row(this.with_group(late < 0 ? bar : last + late));
    }

    /** As `show_first_bar`, after a jump to a date. */
    show_bars_at(date, day) {
        const { key, top } = this.place_of_bars(date, day);
        if (key) this.scroll_to_row(this.index_by_key.get(key), 0, 'smooth');
        else if (top !== null) {
            this.set_going('smooth', { top });
            this.wrapper.scrollTo({ top, behavior: 'smooth' });
        }
    }

    /** Where a jump to this date moves the list: the `key` of a row, or a `top`, or neither.
     * `day`: the day that was asked for; `true` for today. */
    place_of_bars(date, day) {
        if (day === this.opts.today()) day = true;
        const { scrollTop, scrollHeight, clientHeight } = this.wrapper;
        const { list_moved } = this;
        const at_end = scrollHeight - clientHeight;
        // not scrolled since the last jump
        const is_there =
            list_moved &&
            Math.abs(scrollTop - Math.min(list_moved.to, at_end)) < 2;
        this.list_moved = null;
        // back to today: the rows that showed before
        if (is_there && day === true) {
            const { first, last } = this.rows_on_screen(true, list_moved.from);
            if (this.rows.slice(first, last).some(this.bar_in_view(date)))
                return { key: null, top: list_moved.from };
        }
        const index = this.bars_index(date, day);
        if (index === undefined) {
            if (is_there) this.list_moved = list_moved;
            return { key: null, top: null };
        }
        const row = this.with_group(index);
        this.list_moved = {
            from: is_there ? list_moved.from : scrollTop,
            to: this.row_top(row),
        };
        return { key: this.row_key(this.rows[row]), top: null };
    }

    /** The group's own row when this is its first one, so its name stays on screen. */
    with_group(index) {
        return this.rows[index - 1]?.type === 'group' ? index - 1 : index;
    }

    /** The first row with a bar on that day, or near it; none when a row on screen has one: late
     * rows stay in view. */
    bars_index(date, day = true) {
        const { first, last } = this.rows_on_screen(true);
        const in_view = this.bar_in_view(date);
        const tests = [in_view];
        if (day !== true) {
            // a bar that runs through all of the dates says little
            const ends_there = this.bar_in_view(date, true);
            const x = this.x_of(day);
            const on_day = (row) => {
                if (!ends_there(row)) return false;
                const bar = this.bar_of(row.task);
                const end = bar.x + (row.task.point ? 1 : bar.width);
                return bar.x < x + this.day_width && end > x;
            };
            tests.unshift(on_day, ends_there);
        }
        for (const test of tests) {
            if (this.rows.slice(first, last).some(test)) return undefined;
            const index = this.rows.findIndex(test);
            if (index !== -1) return index;
        }
        return undefined;
    }

    /** A test for rows with a bar in the dates on screen, or in those `scroll_to(date)` shows; `has_edge`: one that starts or ends there. */
    bar_in_view(date = null, has_edge = false) {
        const left = date ? this.start_left(date) : this.wrapper.scrollLeft;
        const right = left + this.view_width();
        return ({ type, task }) => {
            if (type !== 'task') return false;
            const bar = this.bar_of(task);
            const end = bar.x + bar.width;
            if (has_edge && bar.x < left && end > right) return false;
            return bar.x < right && end > left;
        };
    }

    /** Whether a bar at these dates would show without scrolling sideways. */
    shows_dates(task, start, end) {
        if (!this.origin) return true;
        const at = { ...task, bad_dates: null, start, end };
        return this.bar_in_view()({ type: 'task', task: at });
    }

    show_row(id) {
        const index = this.index_by_id.get(String(id));
        if (index === undefined || this.is_row_on_screen(index)) return;
        this.scroll_to_row(index, this.wrapper.clientHeight / 3);
    }

    /** A draw stops a smooth scroll: until it ends, this is where it goes. */
    set_going(behavior, target) {
        this.going_to =
            behavior === 'smooth'
                ? { ...target, until: performance.now() + SMOOTH_SCROLL_TIME }
                : null;
    }

    /** Ends a smooth scroll that a draw stopped, at once. */
    go_on() {
        const { going_to } = this;
        if (!going_to || performance.now() > going_to.until) return false;
        const { date, where, rows, key, top } = going_to;
        const jump = () => {
            if (date) this.scroll_to(date, where, 'auto', { rows, key, top });
            else if (this.index_by_key.has(key))
                this.scroll_to_row(this.index_by_key.get(key));
            else if (top != null) this.wrapper.scrollTo({ top });
            this.going_to = going_to;
        };
        jump();
        // Chrome drops a scroll that comes while it still ends the one the draw stopped
        requestAnimationFrame(() =>
            requestAnimationFrame(
                () => !this.destroyed && this.going_to === going_to && jump(),
            ),
        );
        return true;
    }

    /** Puts a row this far below the header. */
    scroll_to_row(index, offset = 0, behavior = 'auto') {
        this.date_waiting = null;
        this.set_going(behavior, { key: this.row_key(this.rows[index]) });
        this.wrapper.scrollTo({ top: this.row_top(index) - offset, behavior });
        this.draw_rows();
    }

    reveal(task) {
        if (!task) return;
        const shown = this.shown(task);
        const bar = this.bar_of(shown);
        const left = this.wrapper.scrollLeft;
        if (bar.x + bar.width < left || bar.x > left + this.view_width()) {
            this.opts.go_to(shown.start, task);
        }
    }

    set_selected(id) {
        this.selected_id = id == null ? null : String(id);
        for (const row of this.wrapper.querySelectorAll('.gantt-row')) {
            row.classList.toggle(
                'selected',
                row.dataset.id === this.selected_id,
            );
        }
        this.draw_lit_arrows();
    }

    /** Every link in a light line, or only the selected row's; the selected row's links show darker. */
    set_show_links(show) {
        this.show_links = show;
        this.wrapper.classList.toggle('show-links', show);
        this.draw_arrows();
    }

    /** With every link shown, the row under the pointer shows its links as the selected one does. */
    on_row_hover(e) {
        if (!this.show_links || this.drag || e.pointerType === 'touch') return;
        this.set_hovered(
            e.target.closest('.gantt-row[data-id]')?.dataset.id ?? null,
        );
    }

    set_hovered(id) {
        if (id === this.hovered_id) return;
        this.hovered_id = id;
        if (this.show_links) this.draw_lit_arrows();
    }

    /** Arrows for the selected (and hovered) row; every other link is light when `show_links`. */
    draw_arrows() {
        for (const el of this.wrapper.querySelectorAll('.gantt-arrows'))
            el.remove();
        // a row in more than one group is in `tasks` more than once
        const tasks = new Set(this.tasks);
        const by_id = new Map(
            [...tasks].map((task) => [String(task.id), task]),
        );
        this.links = [];
        for (const task of tasks) {
            for (const id of task.depends_on || []) {
                const from = by_id.get(String(id));
                if (from && from !== task) this.links.push([from, task]);
            }
        }
        this.copies = new Map();
        this.rows.forEach(({ task }, index) => {
            if (!task) return;
            if (this.copies.has(task)) this.copies.get(task).push(index);
            else this.copies.set(task, [index]);
        });
        if (this.show_links) this.add_arrows(this.links, 'all', true);
        this.draw_lit_arrows();
    }

    /** Those of the selected row and the one under the pointer, over the light ones. */
    draw_lit_arrows() {
        this.wrapper.querySelector('.gantt-arrows.lit')?.remove();
        const lit = new Set([this.selected_id]);
        if (this.show_links) lit.add(this.hovered_id);
        const links = (this.links || []).filter((link) =>
            link.some(({ id }) => lit.has(String(id))),
        );
        this.add_arrows(links, 'lit', false);
    }

    add_arrows(links, css_class, light) {
        if (!links.length) return;
        const paths = links.map(([from, to]) =>
            this.arrow_path(from, to, this.copies, light),
        );
        this.wrapper
            .querySelector('.gantt-body')
            .insertAdjacentHTML(
                'beforeend',
                `<svg class="gantt-arrows ${css_class}" width="${this.width}" height="${this.row_top(
                    this.rows.length,
                )}" aria-hidden="true">${paths.join('')}</svg>`,
            );
    }

    /** A row can be in more than one group: the arrow joins the two copies that are closest. */
    arrow_path(from, to, copies, light = false) {
        let [from_index, to_index] = [];
        for (const a of copies.get(from)) {
            for (const b of copies.get(to)) {
                if (
                    from_index === undefined ||
                    Math.abs(a - b) < Math.abs(from_index - to_index)
                ) {
                    [from_index, to_index] = [a, b];
                }
            }
        }
        const [from_top, to_top] = [
            this.row_top(from_index),
            this.row_top(to_index),
        ];
        [from, to] = [this.shown(from), this.shown(to)];
        const a = this.bar_of(from);
        const b = this.bar_of(to);
        const going_up = to_top < from_top;
        const x1 = a.x + a.width - Math.min(10, a.width / 2);
        const gap = (this.row_height - 24) / 2;
        const y1 = from_top + (going_up ? gap : this.row_height - gap);
        const x2 = b.x - (to.point ? 8 : 2);
        const y2 = to_top + this.row_height / 2;
        const clash = !light && this.overlaps(task_end(from), to.start);
        // a row that starts left of the line goes around its bar, along the line between the rows
        const y3 = going_up ? to_top + this.row_height : to_top;
        const line =
            x2 < x1 && this.overlaps(this.busy_until(from), to.start)
                ? `M ${x1} ${y1} V ${y3} H ${x2 - 10} V ${y2} H ${x2}`
                : `M ${x1} ${y1} V ${y2} H ${x2}`;
        return `<g class="gantt-arrow ${clash ? 'clash' : ''} ${light ? 'light' : ''}">
			<path d="${line}" />
			<path d="M ${x2 - 5} ${y2 - 4} L ${x2} ${y2} L ${x2 - 5} ${y2 + 4}" />
		</g>`;
    }
}

/** Shows the tooltip text as the hovered element's `title`. */
const DEFAULT_TOOLTIP = {
    make: () => {
        let target = null;
        return {
            set_text(text, el) {
                target = el;
                el.title = text;
            },
            show() {},
            hide() {
                target?.removeAttribute('title');
                target = null;
            },
        };
    },
    delegate(root, selector) {
        const on_over = (e) => {
            const el = e.target.closest(selector);
            if (el && el.scrollWidth > el.clientWidth)
                el.title = el.textContent;
        };
        root.addEventListener('pointerover', on_over);
        return () => root.removeEventListener('pointerover', on_over);
    },
};

/** A plain list of buttons at the pointer, for when the app has no menu of its own. */
function make_default_menu({ on_close }) {
    let menu = null;
    // the focus goes back here when the menu closes
    let opener = null;
    const close = (reason) => {
        if (!menu) return;
        menu.remove();
        menu = null;
        document.removeEventListener('pointerdown', on_outside, true);
        document.removeEventListener('keydown', on_key, true);
        if (!['replaced', 'destroy'].includes(reason))
            opener?.focus?.({ preventScroll: true });
        on_close(reason);
    };
    const on_outside = (e) => {
        if (!menu.contains(e.target)) close('outside');
    };
    const on_key = (e) => {
        if (e.key === 'Escape') close('escape');
    };
    return {
        open(items, x, y) {
            if (!menu) opener = document.activeElement;
            close('replaced');
            menu = document.createElement('div');
            menu.className = 'gantt-add-menu';
            menu.setAttribute('role', 'menu');
            menu.style.left = x + 'px';
            menu.style.top = y + 'px';
            for (const item of items) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'gantt-add-menu-item';
                button.setAttribute('role', 'menuitem');
                button.textContent = item.label;
                button.addEventListener('click', () => {
                    close('select');
                    item.onclick();
                });
                menu.append(button);
            }
            document.body.append(menu);
            const { width, height } = menu.getBoundingClientRect();
            menu.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
            menu.style.top = `${Math.max(8, Math.min(y, innerHeight - height - 8))}px`;
            menu.querySelector('button')?.focus();
            document.addEventListener('pointerdown', on_outside, true);
            document.addEventListener('keydown', on_key, true);
        },
        destroy: () => close('destroy'),
    };
}
