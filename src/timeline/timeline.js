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
    state_stopped_meaning: 'Cancelled, stopped or on hold',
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
    clashes_with: 'clashes with {0}',
    moves_to: 'moves {0} to {1}',
    moves_rows: 'moves {0} rows',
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

/** A task with no end ends on its start. */
const task_end = (task) => task.end || task.start;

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
        this.opts.go_to ||= (date) => this.scroll_to(date, 'start', 'smooth');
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
        this.rows_hint.addEventListener('click', () =>
            this.scroll_to_row(this.rows_hint_index, 0, 'smooth'),
        );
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
        this.wrapper.addEventListener('click', (e) => this.on_click(e));
        this.wrapper.addEventListener('dblclick', (e) =>
            this.on_double_click(e),
        );
        this.wrapper.addEventListener('keydown', (e) => this.on_keydown(e));
        this.wrapper.addEventListener('pointerdown', (e) =>
            this.on_pointerdown(e),
        );
        this.resize_observer = new ResizeObserver(() => {
            this.tooltip.hide();
            if (this.render_waiting) this.render_late();
            else this.on_scroll();
        });
        this.resize_observer.observe(this.wrapper);
        // the columns hide on phones, also when the window changes but the timeline does not
        this.phone_query = window.matchMedia(PHONE);
        this.on_phone_change = () => this.origin && this.render_late();
        this.phone_query.addEventListener('change', this.on_phone_change);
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
        this.opts.parent.classList.remove('gantt-timeline-host');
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
        this.opts.tasks = tasks;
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
        this.restore_focus(focused);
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
    rows_on_screen(whole = false) {
        const header =
            this.wrapper.querySelector('.gantt-header')?.offsetHeight || 0;
        // until the page sets its height, the timeline is as tall as all its rows
        const height =
            Math.min(this.wrapper.clientHeight, window.innerHeight) - header;
        const first = this.wrapper.scrollTop / this.row_height;
        const last = (this.wrapper.scrollTop + height) / this.row_height;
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
    draw_rows(also = []) {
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
        if (type !== 'task') return null;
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
        return { name, key, id: el.dataset.id };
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
        const index = this.index_by_key.get(key) ?? this.index_by_id.get(id);
        this.focus_row(index, [name, 'gantt-name']);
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
            for (const value of [task.start, task.end]) {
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
        const end = is_before(parse(task_end(task)), parse(task.start))
            ? task.start
            : task_end(task);
        const right = this.opts.datetime
            ? this.x_of(end)
            : this.x_of(end) + this.day_width;
        return { x, width: Math.max(6, right - x) };
    }

    /** Whether the task has no end of its own: drags keep it without one. */
    has_no_end(task) {
        return task.no_end ?? (!task.point && !task.end);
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
        this.columns = this.is_phone() ? [] : this.opts.get_columns?.() || [];
        const width = this.columns.reduce(
            (sum, column) => sum + column.width,
            0,
        );
        this.wrapper.classList.toggle('has-columns', this.columns.length > 0);
        this.wrapper.style.setProperty('--gantt-columns-width', `${width}px`);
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
        const cells = this.columns.map(
            (column) =>
                `<span class="gantt-cell ${esc(column.align || '')}" style="width: ${column.width}px">${
                    column.html(task) ||
                    `<span class="gantt-cell-empty">–</span>`
                }</span>`,
        );
        return cells.join('') + `<span class="gantt-cell-end"></span>`;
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
        const right = Math.min(this.days, left + count);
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
                    }" style="left: ${unit.x}px; max-width: ${unit.width}px">${
                        unit.today ? this.text('today', unit.label) : unit.label
                    }</div>`,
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
        while (this.is_off(working, own)) working = add_days(working, step);
        return this.date_string(working);
    }

    /** The day `count` working days on from `start`, which is one. */
    add_working_days(start, count, own = null) {
        let day = parse(start);
        for (let left = count - 1; left > 0; ) {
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
        return `
			<div class="gantt-row gantt-group-row" data-row-group="${esc(row.key)}">
				<button type="button" class="gantt-name gantt-group" data-group="${esc(row.key)}" aria-expanded="${
                    row.open
                }">
					${this.icon_html(row.open ? 'chevron-down' : 'chevron-right', 'sm')}
					<span class="gantt-group-label">${row.label_html}</span>
					<span class="gantt-group-count">${this.group_count(row)}</span>
				</button>
				<div class="gantt-lane" style="width: ${this.width}px">${this.rollup_html(row)}${
                    row.user ? this.user_busy_html(row.user) : ''
                }</div>
			</div>`;
    }

    /** One thin bar for the loaded rows of a group, with their dates. */
    rollup_html({ span }) {
        if (!span) return '';
        const bar = this.bar_of({ ...span, point: false });
        const shown = this.clip(bar);
        if (!shown.width) return '';
        const dates = esc(this.format_range(span.start, span.end, false));
        const state = span.state ? `state-${esc(span.state)}` : '';
        return `<div class="gantt-rollup ${state}" style="left: ${shown.x}px; width: ${
            shown.width
        }px"></div><span class="gantt-rollup-dates" style="left: ${
            bar.x + bar.width + 8
        }px">${dates}</span>`;
    }

    /** With rows in other dates, also how many there are in all. */
    group_count({ count, total }) {
        if (count == null) return '';
        const [shown, all] = [count, total].map((number) =>
            this.opts.format_number(number),
        );
        return total == null || count === total
            ? shown
            : this.text('count_of', shown, all);
    }

    user_busy_html(user) {
        const ranges = this.opts.get_calendar?.()?.busy?.[user] || [];
        return ranges
            .map((range) => {
                const label = this.text('on_leave_band', range.label || '');
                return `<div class="gantt-busy-band" style="${this.days_style(
                    range,
                )}" data-tooltip="${esc(label)}"><span class="ellipsis">${esc(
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
        const bar = this.bar_of(
            preview && !preview.pushed ? { ...task, ...preview } : task,
        );
        const shown = this.clip(bar);
        const id = esc(String(task.id));
        const title = esc(task.name);
        const spoken = [
            task.name,
            this.format_range(task.start, task.end, task.point),
            task.status,
            task.progress ? `${Math.round(task.progress)}%` : '',
            ...this.notes_of(task).map(([, text]) => text),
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
                task.tone && `tone-${task.tone}`,
                task.state && `state-${task.state}`,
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
        const label_x = this.label_x(task, bar);
        return `
			<div class="gantt-row ${group === null ? '' : 'in-group'} ${
                String(task.id) === this.selected_id ? 'selected' : ''
            }" data-id="${id}" data-row-group="${esc(group ?? '')}">
				${name}
				<div class="gantt-lane" style="width: ${this.width}px">
					${this.ghost_html(task)}
					${this.preview_html(task, preview)}
					${marker}
					<span class="gantt-label ${muted}" style="left: ${label_x}px">${
                        task.state === 'stopped' ? `<s>${title}</s>` : title
                    }${this.notes_html(task)}</span>
					<button type="button" class="gantt-edge" data-id="${id}" hidden></button>
				</div>
			</div>`;
    }

    /** Where the bar was at the compared date, as a dashed box. */
    ghost_html(task) {
        const was = task.change?.was;
        if (!was?.start || task.point) return '';
        const bar = this.clip(
            this.bar_of({
                ...task,
                start: was.start,
                end: was.end || was.start,
            }),
        );
        if (!bar.width) return '';
        return `<div class="gantt-ghost" style="left: ${bar.x}px; width: ${bar.width}px"></div>`;
    }

    /** A dashed box where a pushed row would go, or where an edited row was. */
    preview_html(task, preview) {
        if (!preview || task.point) return '';
        const dates = preview.pushed ? preview : task;
        const bar = this.clip(
            this.bar_of({ ...task, start: dates.start, end: dates.end }),
        );
        if (!bar.width) return '';
        const kind = preview.pushed ? 'pushed' : '';
        return `<div class="gantt-ghost ${kind}" style="left: ${bar.x}px; width: ${bar.width}px"></div>`;
    }

    note_list_html(notes) {
        return notes
            .map(
                ([kind, text]) =>
                    `<span class="gantt-note ${kind}"> · ${esc(text)}</span>`,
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
        return this.note_list_html(this.late_of(task));
    }

    notes_html(task) {
        const notes = this.notes_of(task);
        if (task.stopped) notes.unshift(['', task.stopped]);
        return this.note_list_html(notes);
    }

    /** The first word of a user's name. */
    first_name(user) {
        return this.opts.user_name(user).split(' ')[0];
    }

    /** What to know about a row besides its status, as [kind, text]. */
    notes_of(task) {
        const notes = this.late_of(task);
        if (this.has_bad_dates(task))
            notes.push(['warning', this.text('end_before_start')]);
        else if (this.has_no_end(task))
            notes.push(['warning', this.text('no_end_date')]);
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
                el.style.left =
                    Math.max(x, Math.min(left, x + width - UPPER_LABEL_ROOM)) +
                    'px';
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
        for (const edge of this.edges) {
            const { el, label, task, bar } = edge;
            if (this.drag?.task === task) continue;
            const side =
                bar.x + bar.width < left + 4
                    ? 'left'
                    : bar.x > right - (this.is_phone() ? 60 : 4)
                      ? 'right'
                      : null;
            el.hidden = !side;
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
                const text = name + esc(when) + this.late_html(task);
                el.innerHTML = side === 'left' ? `‹ ${text}` : `${text} ›`;
            }
            el.style.left = (side === 'left' ? left + 6 : right - 6) + 'px';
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
        const inside = fits && bar.x + bar.width > right - 160;
        label.classList.toggle('inside', inside);
        label.style.left = (inside ? from + 8 : edge.label_x) + 'px';
        if (inside) label.style.maxWidth = room - 16 + 'px';
        else label.style.removeProperty('max-width');
    }

    is_phone() {
        return window.matchMedia(PHONE).matches;
    }

    format(value) {
        const date = parse(value);
        if (!is_valid(date)) return '';
        const options = this.opts.datetime ? { ...DAY, ...TIME } : DAY;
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
            this.opts.datetime ? { ...DAY, ...TIME } : DAY,
        );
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
        this.drag = {
            el,
            task,
            pointer_id: e.pointerId,
            mode: e.target.closest('.gantt-handle')?.dataset.mode || 'move',
            x0: e.clientX,
            x: e.clientX,
            scroll0: this.wrapper.scrollLeft,
            delta: 0,
            moved: false,
            label: el.parentElement.querySelector('.gantt-label'),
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
        // a failed load is handled again when the bar is dropped
        if (!drag.moved) this.load_dragged_calendar(drag)?.catch?.(() => {});
        drag.moved = true;
        this.wrapper.classList.add('dragging');
        this.move_drag();
    };

    /** Draws the bar where the pointer is: the pointer or the timeline under it moved. */
    move_drag() {
        const drag = this.drag;
        const moved = drag.x - drag.x0 + this.wrapper.scrollLeft - drag.scroll0;
        const step_width =
            (this.day_width * this.step_minutes) / MINUTES_PER_DAY;
        drag.delta = Math.round(moved / step_width) * this.step_minutes;
        const { start, end } = this.dragged_dates(drag);
        const bar = this.bar_of({ ...drag.task, start, end });
        const shown = drag.task.point ? bar : this.clip(bar);
        drag.el.style.left = shown.x + 'px';
        if (!drag.task.point) drag.el.style.width = shown.width + 'px';
        drag.label.hidden = false;
        drag.label.classList.add('dragged');
        drag.label.style.left = this.label_x(drag.task, bar) + 'px';
        const dates = this.format_range(start, end, drag.task.point);
        drag.notes = this.check_move(drag.task, start, end);
        drag.label.innerHTML =
            esc(`${drag.task.name} · ${dates}`) +
            this.note_list_html(
                drag.notes.map(([kind, text]) => [
                    kind === 'moved' ? 'warning' : kind,
                    text,
                ]),
            );
        this.set_preview(drag.task, start, end);
        this.keep_label_on_screen(drag.label, bar);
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
        // over its own bar it hides where the bar is: cut short on the side with more room
        if (before > right - x) {
            label.style.left = left + 'px';
            label.style.maxWidth = before + 'px';
        } else {
            label.style.maxWidth = right - x + 'px';
        }
    }

    /** Warnings for a move to these dates, as [kind, text]; the move still saves. */
    check_move(task, start, end) {
        const day = (value) =>
            this.opts.datetime
                ? String(value).slice(0, 16)
                : String(value).slice(0, 10);
        const [from, to] = [day(start), day(end)];
        const ends_after = (a, b) => this.overlaps(day(a), day(b));
        const notes = [];
        const blocker = (task.depends_on || [])
            .map(
                (id) =>
                    this.tasks.find(
                        (other) => String(other.id) === String(id),
                    ) || this.opts.find_task?.(id),
            )
            .find(
                (other) =>
                    other &&
                    task_end(other) &&
                    ends_after(task_end(other), from),
            );
        if (blocker)
            notes.push([
                'late',
                this.text('starts_before', blocker.full_name || blocker.name),
            ]);
        const resource = this.opts.resource;
        const value = resource && task.values?.[resource];
        const pushed = [...this.preview_of(task, start, end)].slice(1);
        const pushed_ids = new Set(pushed.map(([id]) => id));
        const clash =
            value &&
            this.tasks.find(
                (other) =>
                    other !== task &&
                    !pushed_ids.has(String(other.id)) &&
                    other.start &&
                    other.values?.[resource] === value &&
                    !['done', 'stopped'].includes(other.state) &&
                    ends_after(to, other.start) &&
                    ends_after(task_end(other), from),
            );
        if (clash)
            notes.push([
                'warning',
                this.text('clashes_with', clash.full_name || clash.name),
            ]);
        if (pushed.length === 1) {
            const [[id, dates]] = pushed;
            const other =
                this.tasks.find((t) => String(t.id) === id) ||
                this.opts.find_task?.(id);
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
        return this.tasks.filter(
            (other) =>
                other.depends_on?.some(
                    (id) => String(id) === String(task.id),
                ) &&
                other.start &&
                is_before(parse(other.start), parse(end)) &&
                moves(other.values),
        );
    }

    /** Shows a row at unsaved dates and where the rows it pushes would go; no task clears it. */
    set_preview(task, start, end) {
        if (!this.drag) this.held_preview = task ? [task, start, end] : null;
        const preview = task ? this.preview_of(task, start, end) : null;
        const key = preview && JSON.stringify([...preview]);
        if (key === this.preview_key) return;
        const ids = new Set([
            ...(this.preview?.keys() || []),
            ...(preview?.keys() || []),
        ]);
        this.preview = preview;
        this.preview_key = key;
        if (!this.rows?.length) return;
        for (const [index, { el }] of this.drawn) {
            const id =
                this.rows[index].task && String(this.rows[index].task.id);
            if (!ids.has(id) || (this.drag && el.contains(this.drag.el)))
                continue;
            el.remove();
            this.drawn.delete(index);
        }
        this.draw_rows();
        this.draw_arrows();
        this.update_edges();
    }

    /** Each row a save moves goes to a day after the end of the one it waits for, and so on down. */
    preview_of(task, start, end) {
        const dates = new Map([[String(task.id), { start, end }]]);
        const queue = [[task, end]];
        while (queue.length) {
            const [from, from_end] = queue.shift();
            for (const other of this.pushed_by(from, from_end)) {
                if (dates.has(String(other.id))) continue;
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
                dates.set(String(other.id), {
                    start: format_date(new_start, pattern),
                    ...(no_end
                        ? { no_end }
                        : { end: format_date(new_end, pattern) }),
                    pushed: true,
                });
                queue.push([other, format_date(new_end, pattern)]);
            }
        }
        return dates;
    }

    /** A row at the dates the preview gives it. */
    shown(task) {
        const dates = this.preview?.get(String(task.id));
        return dates ? { ...task, start: dates.start, end: dates.end } : task;
    }

    /** The working days a moved bar keeps; 0 when it moves by plain days. */
    kept_working_days({ task, mode, delta }) {
        if (!delta || mode !== 'move' || task.point || this.opts.datetime)
            return 0;
        if (this.has_bad_dates(task)) return 0;
        return (
            this.working_days(task.start, task_end(task), this.own_off(task)) ||
            0
        );
    }

    /** The holidays a moved bar passes decide its dates. Returns a promise while they load. */
    load_dragged_calendar(drag) {
        if (drag.mode !== 'move' || drag.task.point || this.opts.datetime)
            return null;
        const { start, end } = this.dragged_dates(drag);
        const dates = [start, end, drag.task.start, task_end(drag.task)].sort();
        return this.opts.load_calendar?.(dates[0], dates[3]);
    }

    dragged_dates(drag) {
        const { task, mode, delta } = drag;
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
        const shortest = this.opts.datetime ? 30 : 0;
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
        const { task, mode } = drag;
        const dates = this.dragged_dates(drag);
        const differs = (a, b) => !is_same(parse(a), parse(b));
        const changed = {};
        if (mode !== 'end' && differs(dates.start, task.start))
            changed.start = dates.start;
        const moves_end =
            mode === 'end' || (mode === 'move' && !this.has_no_end(task));
        if (
            moves_end &&
            (this.has_no_end(task) || differs(dates.end, task_end(task)))
        )
            changed.end = dates.end;
        return changed;
    }

    end_drag() {
        const drag = this.drag;
        this.drag = null;
        this.preview = this.preview_key = null;
        if (this.held_preview) this.set_preview(...this.held_preview);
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
        this.cancel_drag();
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
    scroll_to(date, where = 'start', behavior = 'auto', { rows = false } = {}) {
        if (!this.origin) {
            this.show_waiting = { date, where, rows };
            return;
        }
        const view = this.view_width();
        const x = this.x_of(date);
        const left =
            where === 'center'
                ? Math.max(0, x - view / 2)
                : this.start_left(date);
        const index = rows ? this.bars_index(date) : undefined;
        if (index === undefined)
            return this.wrapper.scrollTo({ left, behavior });
        this.wrapper.scrollTo({ left, top: this.row_top(index), behavior });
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
            return this.opts.go_to(task.start, task);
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
        if (!el && this.tooltip_el?.matches(':focus-visible')) return;
        this.hide_tooltip();
        if (!el || this.drag || e.pointerType === 'touch') return;
        this.set_tooltip(el);
        this.place_tooltip(e.clientX);
        this.tooltip.show(false);
    }

    on_focusin(e) {
        const el = e.target.closest(TOOLTIP_PARTS);
        if (!el?.matches(':focus-visible')) return;
        this.hide_tooltip();
        this.set_tooltip(el);
        // after the scroll that brings it on screen, which hides the tooltip
        requestAnimationFrame(() => {
            if (this.tooltip_el !== el) return;
            const { left, right } = el.getBoundingClientRect();
            const end = this.wrapper.getBoundingClientRect().right;
            const start = el.closest('.gantt-lane')
                ? end - this.view_width()
                : left;
            this.place_tooltip(
                (Math.max(left, start) + Math.min(right, end)) / 2,
            );
            this.tooltip.show(true);
        });
    }

    set_tooltip(el) {
        this.tooltip_el = el;
        this.tooltip.set_text(
            el.dataset.tooltip || this.tooltip_text(this.task_of(el)),
            el,
        );
    }

    tooltip_text(task) {
        const notes = this.notes_of(task).map(([, text]) => text);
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
    }

    /** Says why a bar whose dates can't change does not move. */
    watch_locked_drag(down, task) {
        const on_up = (up) => {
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

    /** Scrolls down to the first bar in the dates on screen, when the rows on screen have none. */
    show_first_bar() {
        const has_bar = this.bar_in_view();
        const { first, last } = this.rows_on_screen(true);
        if (this.rows.slice(first, last).some(has_bar)) return;
        const index = this.rows.findIndex(has_bar);
        if (index !== -1) this.scroll_to_row(index);
    }

    /** After a jump to a date: scrolls to the first bar that starts there, or else one that is there. */
    show_bars_at(date) {
        const index = this.bars_index(date);
        if (index !== undefined) this.scroll_to_row(index, 0, 'smooth');
    }

    bars_index(date) {
        return [this.bar_in_view(date, true), this.bar_in_view(date)]
            .map((test) => this.rows.findIndex(test))
            .find((index) => index !== -1);
    }

    /** A test for rows with a bar in the dates on screen, or in those `scroll_to(date)` shows. */
    bar_in_view(date = null, starts = false) {
        const left = date ? this.start_left(date) : this.wrapper.scrollLeft;
        const right = left + this.view_width();
        return ({ type, task }) => {
            if (type !== 'task') return false;
            const bar = this.bar_of(task);
            return (
                bar.x < right &&
                (starts ? bar.x >= left : bar.x + bar.width > left)
            );
        };
    }

    show_row(id) {
        const index = this.index_by_id.get(String(id));
        if (index === undefined || this.is_row_on_screen(index)) return;
        this.scroll_to_row(index, this.wrapper.clientHeight / 3);
    }

    /** Puts a row this far below the header. */
    scroll_to_row(index, offset = 0, behavior = 'auto') {
        this.wrapper.scrollTo({ top: this.row_top(index) - offset, behavior });
        this.draw_rows();
    }

    reveal(task) {
        if (!task) return;
        const bar = this.bar_of(task);
        const left = this.wrapper.scrollLeft;
        if (bar.x + bar.width < left || bar.x > left + this.view_width()) {
            this.opts.go_to(task.start, task);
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
        this.draw_arrows();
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
        if (this.show_links) this.draw_arrows();
    }

    /** Arrows for the selected (and hovered) row; every other link is light when `show_links`. */
    draw_arrows() {
        this.wrapper.querySelector('.gantt-arrows')?.remove();
        if (!this.tasks) return;
        const lit = new Set([this.selected_id]);
        if (this.show_links) lit.add(this.hovered_id);
        lit.delete(null);
        lit.delete(undefined);
        // a row in more than one group is in `tasks` more than once
        const tasks = new Set(this.tasks);
        const by_id = new Map(
            [...tasks].map((task) => [String(task.id), task]),
        );
        const links = [];
        for (const task of tasks) {
            for (const id of task.depends_on || []) {
                const from = by_id.get(String(id));
                if (!from || from === task) continue;
                const dark = lit.has(String(id)) || lit.has(String(task.id));
                if (dark || this.show_links) links.push([from, task, !dark]);
            }
        }
        // the dark ones over the light ones
        links.sort((a, b) => b[2] - a[2]);
        const copies = new Map();
        this.rows.forEach(({ task }, index) => {
            if (task) copies.set(task, [...(copies.get(task) || []), index]);
        });
        const paths = links
            .filter(([from, to]) => copies.has(from) && copies.has(to))
            .map(([from, to, light]) =>
                this.arrow_path(from, to, copies, light),
            );
        if (!paths.length) return;
        const body = this.wrapper.querySelector('.gantt-body');
        body.insertAdjacentHTML(
            'beforeend',
            `<svg class="gantt-arrows" width="${this.width}" height="${this.row_top(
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
        const y1 = from_top + (going_up ? 8 : this.row_height - 8);
        const x2 = b.x - (to.point ? 8 : 2);
        const y2 = to_top + this.row_height / 2;
        const clash = !light && this.overlaps(task_end(from), to.start);
        // a row that starts left of the line goes around its bar, along the line between the rows
        const y3 = going_up ? to_top + this.row_height : to_top;
        const line =
            x2 < x1 && this.overlaps(task_end(from), to.start)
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
