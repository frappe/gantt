<div align="center" markdown="1">
    <img src=".github/gantt-logo.jpg" width="80">
    <h1>Frappe Gantt</h1>

**A modern, configurable, Gantt library for the web.**

</div>

![Hero Image](.github/hero-image.png)

## Frappe Gantt

Gantt charts are bar charts that visually illustrate a project's tasks, schedule, and dependencies. With Frappe Gantt, you can build beautiful, customizable, Gantt charts with ease.

You can use it anywhere from hobby projects to tracking the goals of your team at the worksplace.

[ERPNext](https://erpnext.com/) uses Frappe Gantt.

### Motivation

We needed a Gantt View for ERPNext. Surprisingly, we couldn't find a visually appealing Gantt library that was open source - so we decided to build it. Initially, the design was heavily inspired by Google Gantt and DHTMLX.

### Key Features

-   **Customizable Views**: customize the timeline based on various time periods - day, hour, or year, you have it. You can also create your own views.
-   **Ignore Periods**: exclude weekends and other holidays from your tasks' progress calculation.
-   **Configure Anything**: spacing, edit access, labels, you can control it all. Change both the style and functionality to meet your needs.
-   **Multi-lingual Support**: suitable for companies with an international base.

## Usage

Install with:

```bash
npm install frappe-gantt
```

Include it in your HTML:

```html
<script src="frappe-gantt.umd.js"></script>
<link rel="stylesheet" href="frappe-gantt.css" />
```

Or from the CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/frappe-gantt/dist/frappe-gantt.umd.js"></script>
<link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/frappe-gantt/dist/frappe-gantt.css"
/>
```

Start using Gantt:

```js
let tasks = [
  {
    id: '1',
    name: 'Redesign website',
    start: '2016-12-28',
    end: '2016-12-31',
    progress: 20
  },
  ...
]
let gantt = new Gantt("#gantt", tasks);

// Use .refresh to update the chart
gantt.refresh([...tasks, new_task]);
```

### Configuration

Frappe Gantt offers a wide range of options to customize your chart.

| **Option**               | **Description**                                               | **Possible Values**                                                                                                                                                          | **Default**                                         |
| ------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `arrow_curve`            | Curve radius of arrows connecting dependencies.               | Any positive integer.                                                                                                                                                        | `5`                                                 |
| `auto_move_label`        | Move task labels when user scrolls horizontally.              | `true`, `false`                                                                                                                                                              | `false`                                             |
| `bar_corner_radius`      | Radius of the task bar corners (in pixels).                   | Any positive integer.                                                                                                                                                        | `3`                                                 |
| `bar_height`             | Height of task bars (in pixels).                              | Any positive integer.                                                                                                                                                        | `30`                                                |
| `container_height`       | Height of the container.                                      | `auto` - fits all tasks - _or_ a positive integer (for pixels) - _or_ a CSS height, as `60vh`.                                                                               | `auto`                                              |
| `column_width`           | Width of each column in the timeline.                         | Any positive integer.                                                                                                                                                        | 45                                                  |
| `date_format`            | Format for displaying dates.                                  | Any valid JS date format string.                                                                                                                                             | `YYYY-MM-DD`                                        |
| `upper_header_height`    | Height of the upper header in the timeline (in pixels).       | Any positive integer.                                                                                                                                                        | `45`                                                |
| `lower_header_height`    | Height of the lower header in the timeline (in pixels).       | Any positive integer.                                                                                                                                                        | `30`                                                |
| `snap_at`                | Snap tasks at particular intervel while resizing or dragging. | Any _interval_ (see below)                                                                                                                                                   | `1d`                                                |
| `infinite_padding`       | Whether to extend timeline infinitely when user scrolls.      | `true`, `false`                                                                                                                                                              | `true`                                              |
| `holidays`               | Highlighted holidays on the timeline.                         | Object mapping CSS colors to holiday types. Types can either be a) 'weekend', or b) array of _strings_ or _date objects_ or _objects_ in the format `{date: ..., name: ...}` | `{ 'var(--g-weekend-highlight-color)': 'weekend' }` |
| `is_weekend`             | Determines whether a day is a weekend                         | Function                                                                                                                                                                     | `(d) => d.getDay() === 0 \|\| d.getDay() === 6`     |
| `ignore`                 | Ignored areas in the rendering                                | `weekend` _or_ Array of strings (`weekend` can be present to the array also).                                                                                                | `[]`                                                |
| `language`               | Language for localization.                                    | ISO 639-1 codes like `en`, `fr`, `es`.                                                                                                                                       | `en`                                                |
| `lines`                  | Determines which grid lines to display.                       | `none` for no lines, `vertical` for only vertical lines, `horizontal` for only horizontal lines, `both` for complete grid.                                                   | `both`                                              |
| `move_dependencies`      | Whether moving a task automatically moves its dependencies.   | `true`, `false`                                                                                                                                                              | `true`                                              |
| `padding`                | Padding around task bars (in pixels).                         | Any positive integer.                                                                                                                                                        | `18`                                                |
| `popup_on`               | Event to trigger the popup display.                           | `click` _or_ `hover`                                                                                                                                                         | `click`                                             |
| `readonly_progress`      | Disables editing task progress.                               | `true`, `false`                                                                                                                                                              | `false`                                             |
| `readonly_dates`         | Disables editing task dates.                                  | `true`, `false`                                                                                                                                                              | `false`                                             |
| `readonly`               | Disables all editing features.                                | `true`, `false`                                                                                                                                                              | `false`                                             |
| `scroll_to`              | Determines the starting point when chart is rendered.         | `today`, `start`, `end`, or a date string.                                                                                                                                   | `today`                                             |
| `show_expected_progress` | Shows expected progress for tasks.                            | `true`, `false`                                                                                                                                                              | `false`                                             |
| `today_button`           | Adds a button to navigate to today’s date.                    | `true`, `false`                                                                                                                                                              | `true`                                              |
| `view_mode`              | The initial view mode of the Gantt chart.                     | `Day`, `Week`, `Month`, `Year`.                                                                                                                                              | `Day`                                               |
| `view_mode_select`       | Allows selecting the view mode from a dropdown.               | `true`, `false`                                                                                                                                                              | `false`                                             |

Apart from these ones, two options - `popup` and `view_modes` (plural, not singular) - are available. They have "sub"-APIs, and thus are listed separately.

#### View Mode Configuration

The `view_modes` option determines all the available view modes for the chart. It should be an array of objects.

Each object can have the following properties:

-   `name` (string) - the name of view mode.
-   `padding` (interval) - the time above.
-   `step` - the interval of each column
-   `lower_text` (date format string _or_ function) - the format for text in lower header. Blank string for none. The function takes in `currentDate`, `previousDate`, and `lang`, and should return a string.
-   `upper_text` (date format string _or_ function) - the format for text in upper header. Blank string for none. The function takes in `currentDate`, `previousDate`, and `lang`, and should return a string.
-   `upper_text_frequency` (number) - how often the upper text has a value. Utilized in internal calculation to improve performance.
-   `thick_line` (function) - takes in `currentDate`, returns Boolean determining whether the line for that date should be thicker than the others.

Three other options allow you to override general configuration for this view mode alone:

-   `date_format`
-   `column_width`
-   `snap_at`
    For details, see the above table.

#### Popup Configuration

`popup` is a function. If it returns

-   `false`, there will be no popup.
-   `undefined`, the popup will be rendered based on manipulation within the function
-   a HTML string, the popup will be that string.

The function receives one object as an argument, containing:

-   `task` - the task as an object
-   `chart` - the entire Gantt chart
-   `get_title`, `get_subtitle`, `get_details` (functions) - get the relevant section as a HTML node.
-   `set_title`, `set_subtitle`, `set_details` (functions) - take in the HTML of the relevant section
-   `add_action` (function) - accepts two parameters, `html` and `func` - respectively determining the HTML of the action and the callback when the action is pressed.

### API

Frappe Gantt exposes a few helpful methods for you to interact with the chart:

| **Name**            | **Description**                                       | **Parameters**                                                                                                                                                               |
| ------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.update_options`   | Re-renders the chart after updating specific options. | `new_options` - object containing new options.                                                                                                                               |
| `.change_view_mode` | Updates the view mode.                                | `view_mode` - Name of view mode _or_ view mode object (see above) and `maintain_pos` - whether to go back to current scroll position after rerendering, defaults to `false`. |
| `.scroll_current`   | Scrolls to the current date                           | No parameters.                                                                                                                                                               |
| `.update_task`      | Re-renders a specific task bar alone                  | `task_id` - id of task and `new_details` - object containing the task properties to be updated.                                                                              |

## Timeline

`frappe-gantt/timeline` is a second, separate entry. It is the timeline of the Frappe desk Gantt view: names on the left, dates on top, one row per task, with groups, columns, dependency arrows, days off and drag to change dates. It draws HTML, not SVG, and only the rows near the screen (the dependency arrows are all drawn). With a script tag, load `dist/frappe-gantt-timeline.umd.js` and `dist/frappe-gantt-timeline.css`, and use `FrappeGanttTimeline.Timeline`.

```js
import { Timeline } from 'frappe-gantt/timeline';
import 'frappe-gantt/timeline.css';

const tasks = [
    {
        id: '1',
        name: 'Design',
        start: '2026-03-02',
        end: '2026-03-12',
        progress: 40,
        tone: 'blue',
        editable: true,
        resizable: true,
    },
    {
        id: '2',
        name: 'Build',
        start: '2026-03-13',
        end: '2026-03-27',
        depends_on: ['1'],
        tone: 'green',
        editable: true,
    },
];

const timeline = new Timeline({
    parent: document.querySelector('#timeline'),
    tasks,
    zoom: 'Day',
    column_label: 'Task',
    show_links: true,
    // only the dates that changed are given
    on_change: (task, dates) => {
        Object.assign(task, dates);
        timeline.render({ keep_scroll: true });
    },
});
// opens on the first task; without `show` it opens on today
timeline.render({ show: { date: '2026-03-02' } });
```

Give the parent a height: the timeline fills it and scrolls inside it.

The timeline does not change your tasks. After a drag, `on_change` must save the new dates and draw again at once, as in the example. Until then the bar stays where it was dropped, and the next drag starts from the old dates. `on_change` is also called for a task that `set_tasks` removed during the drag.

Task fields besides `id`, `name`, `start` and `end`:

-   `editable`: the bar can be dragged to new dates (needs `on_change`); `resizable` also lets its ends be dragged. Drags work with a mouse or pen; a finger scrolls.
-   `point`: a one-day milestone, drawn as a diamond.
-   `progress`: 0 to 100.
-   `depends_on`: the ids of the tasks it waits for (arrows show with `show_links`).
-   `tone`: the bar colour, `blue`, `green`, `amber` or `red`; without it the bar is grey.
-   `state`: one of `STATES`. It adds the class `state-<state>` (a `draft` bar is dashed). A `stopped` row has its name struck through. `done` and `stopped` rows do not count for `resource` clashes.
-   `done`: shows a check on the bar and greys the name.
-   `stopped`: a short text, such as "Cancelled", shown after the name; it also greys the name.
-   `status`: a text for screen readers and the tooltip.
-   `hidden`: the row is not drawn. With `get_rows`, leave out hidden rows and rows without a `start` yourself.
-   `custom_class`: more classes for the bar.
-   `whole_days`: with `datetime`, whether the bar runs through the last day. Without it, that is so when `start` and `end` are both at 00:00, except in Hour zoom.
-   `values`: the row's own data, for `resource` and `moves_waiting`.
-   `full_name`: the name in warnings about this row, such as "waits for ..."; else `name`.
-   `late_days`: a number above 0 shows "{0}d late". `overdue: true` shows "late" without a number. `late_status` is a text after it, such as "In progress", on a row with `state: 'late'`.
-   `waits_for_late`: the task this row waits for, when that task is late; shows "waits for ...".
-   `notes`: more to show after the name, as `[[kind, text]]`. `kind` gives the colour: `'warning'` is amber, `''` is grey.
-   `bad_dates`: the end is before the start. The timeline finds this itself when you leave it out.
-   `no_end`: the row has no end date. A drag then changes only the start, unless the end itself is dragged.
-   `change`: what changed since a date you compare with: `{ was: {start, end}, added, shift, by }`. `was` draws a dashed box at the old dates; `added: true` shows "new"; `shift` is the days it moved (more than 0 is later); `by` is the user who moved it.
-   `busy`: leave of the people on the row, `[{user, from, to}]`. It shows as bands on the bar and a note.
-   `off`: more days off to show as bands on the bar, `[{from, to, label}]`. One with a `label`, such as a leave, is also told after the name.

A task with no `end` ends on its start.

To give one bar its own colour, add a class that starts with `color-` (in `custom_class`) and set `--gantt-bar-color` on the bar, for example with `.color-teal { --gantt-bar-color: #0d9488; }`. This colour is used over the `tone` and `state` colours.

Dates are strings: `YYYY-MM-DD`, or `YYYY-MM-DD HH:mm:ss` with `datetime: true`. The timeline reads them as wall time (in UTC), so every day has 24 hours, also on the days the clocks change.

With `get_columns`, the names take `--gantt-title-width` (240px) and the columns come after them; a column that leaves less than 200px for the dates is not drawn. The smallest useful `--gantt-row-height` is 24px.

The parent needs a width and a height of its own (in a flex row, give it `flex: 1`); with neither, nothing is drawn. Without `get_range`, the canvas covers only the tasks' dates, so `show_date()` past them stops at the canvas end. The parent sets the sizes with CSS variables: `--gantt-name-width` (default `280px`; under 768px wide the timeline sets `0px` itself, so set your own value only for wide screens), `--gantt-row-height` (`40px`, always in px) and `--gantt-head-height` (`48px`). Colours, spaces and fonts use Frappe's design tokens, each with a light-theme fallback. For a dark theme, set these on `:root` (the add menu is in `body`) and give the parent a background: `--bg-color`, `--border-color`, `--ink-gray-3` to `--ink-gray-9`, `--surface-gray-1` to `--surface-gray-5`, `--outline-gray-3`, `--outline-gray-4`, and the state colours `--ink-*`, `--surface-*` and `--outline-*` in blue, green, amber and red (see `src/timeline/timeline.css` for the exact list).

### Timeline options

| **Option**                                | **Description**                                                                                                                                                                                                                                      | **Default**                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `parent`                                  | The element the timeline draws in. Its children are replaced.                                                                                                                                                                                        | required                                                |
| `tasks`                                   | The rows. See the task fields above.                                                                                                                                                                                                                 | required                                                |
| `show_links`                              | Draw the dependency arrows.                                                                                                                                                                                                                          | `false`                                                 |
| `zoom`                                    | `Hour`, `Day`, `Week` or `Month`.                                                                                                                                                                                                                    | `Day`                                                   |
| `datetime`                                | The dates have a time.                                                                                                                                                                                                                               | `false`                                                 |
| `column_label`                            | The heading of the name column, and the name in the add menu ("Add Task on ...").                                                                                                                                                                    | none                                                    |
| `texts`                                   | The texts the timeline shows, by key. See `DEFAULT_TEXTS` for the keys and the English texts.                                                                                                                                                        | `DEFAULT_TEXTS`                                         |
| `language`                                | The language of the dates, as a language code.                                                                                                                                                                                                       | `en`                                                    |
| `month_first`                             | In English, the month comes before the day.                                                                                                                                                                                                          | `true`                                                  |
| `week_start`                              | The first day of the week, `0` for Sunday.                                                                                                                                                                                                           | `0`                                                     |
| `today()`, `now()`                        | Today, and now, as date strings. Without `now()`, it is the browser's clock time on `today()`.                                                                                                                                                       | the browser's clock                                     |
| `button_html(opts)`                       | The HTML of a button: `label`, `icon`, `variant`, `size`, `css_class`, `attrs`. Return one `<button>` with `css_class` and `attrs` on it.                                                                                                            | a plain `<button class="gantt-button">`                 |
| `icon_html(name, size)`                   | The HTML of an icon.                                                                                                                                                                                                                                 | a small set of SVG icons                                |
| `tooltip`                                 | `{ make(anchor), delegate(root, selector) }`. `make` gives `{ set_text(text, el), show(now), hide() }`. `delegate` can return a function that removes its listeners.                                                                                 | the `title` attribute                                   |
| `add_menu`                                | `{ make({ on_close }) }`, which gives `{ open(items, x, y), destroy() }` (`destroy` is optional). `on_close('outside')` for a click outside it.                                                                                                      | a plain list of buttons                                 |
| `user_name(user)`                         | The full name of a user, for "moved by" and leave notes.                                                                                                                                                                                             | the user as it is                                       |
| `format_number(number)`                   | A count in a group row.                                                                                                                                                                                                                              | `String(number)`                                        |
| `get_rows()`                              | Rows with groups: `{type: 'group', key, open, count, total, label_html, span, user}`, `{type: 'task', task, group}`, `{type: 'more', key, text}`. See below.                                                                                         | the tasks                                               |
| `get_columns()`                           | Columns after the name: `{key, label, width, align, html(task)}`. `align: 'end'` puts the value on the right. `html` gives HTML; escape it.                                                                                                          | none                                                    |
| `get_range()`                             | The loaded dates, as `{from, to}`.                                                                                                                                                                                                                   | the first start to the last end of the tasks, and today |
| `get_calendar()`                          | Days off: `{holidays, covered, off, busy}`. See below. It is called for each day drawn, so keep it cheap (return a stored object).                                                                                                                   | weekends are off                                        |
| `load_calendar(from, to)`                 | Loads the days off for these dates before a dragged bar drops. Return a promise only while it loads, else `null`. It is called for each day a drag passes, so keep it cheap. When it rejects, the bar goes back.                                     | none                                                    |
| `get_empty()`                             | An element or a text to show when there are no rows.                                                                                                                                                                                                 | nothing                                                 |
| `on_select(task, info)`, `on_open(task)`  | A row is clicked, or double-clicked. See below for `info`.                                                                                                                                                                                           | none                                                    |
| `on_add(date)`                            | A click on an empty place in a row; the add menu shows first.                                                                                                                                                                                        | none                                                    |
| `on_change(task, dates, warning, moved)`  | A bar is dragged to new dates. `dates` has only the changed `start` and `end`. `moved` is a `Map` of `String(id)` to `{start, end}` for the rows `moves_waiting` pushes.                                                                             | none                                                    |
| `go_to(date, task)`                       | The chip at the edge of an off-screen bar is clicked.                                                                                                                                                                                                | scrolls to the date                                     |
| `on_toggle_group(key)`, `on_toggle_all()` | A group row, or the button to open or close all groups, is clicked. `key` is a string.                                                                                                                                                               | none                                                    |
| `on_filter()`                             | The Filter button in a `more` row is clicked.                                                                                                                                                                                                        | none                                                    |
| `on_escape()`                             | Escape is pressed in the timeline.                                                                                                                                                                                                                   | none                                                    |
| `on_visible({from, to})`                  | The dates on screen may have changed: after scrolling stops, and after each render. Use it to load more dates, and render again only when you loaded new ones.                                                                                       | none                                                    |
| `resource`                                | A key in each task's `values`. Rows that overlap another row with the same value say so, and a drag warns of it.                                                                                                                                     | none                                                    |
| `keep_working_days`                       | `false` when a moved bar keeps its calendar days, as a leave does, and not its working days.                                                                                                                                                         | `true`                                                  |
| `moves_waiting(values, waits_for)`        | Returns true for a row that moves when the row it waits for ends later; both get the rows' `values`. A row moves when it starts before the new end: it then starts the next day and keeps its length in calendar days. The drag shows where it goes. | none                                                    |
| `find_task(id)`                           | A task that is not in `tasks`, for warnings about rows it waits for.                                                                                                                                                                                 | none                                                    |
| `other_tasks(task)`                       | Tasks that are not in `tasks` but can hold the same `resource`, for the clash warning. It is called for each drag step, so keep it cheap.                                                                                                            | none                                                    |
| `hidden_tasks()`                          | Tasks that are not in `tasks` but can hold the same `resource`, for the clash marks on the bars. Call `set_tasks` when they change.                                                                                                                  | none                                                    |
| `task_at(task, start, end)`               | The task as it would be at other dates, with its `state`, `tone`, `notes` and late fields for them. A drag and `set_preview()` then show those; else they keep the saved ones.                                                                       | none                                                    |
| Frappe-only hooks                         | `on_end`, `on_late_draw`, `on_locked_drag`, `columns_button`, `get_covered_width`. The Frappe desk uses them; a page can leave them out.                                                                                                             | none                                                    |

`get_rows()` details:

-   `label_html` is HTML; escape it.
-   `count` is the rows in the loaded dates and `total` all the rows. Without `total`, only `count` shows.
-   `span`: `{start, end, state, tasks, gaps, notes}`, a thin bar for the group's dates. `state` is one of `STATES`. `tasks`: the group's rows; its bar then follows them while a drag or a preview moves them, and it says how many of them clash. `gaps: true` leaves the free time between them empty, and `stopped` rows take no time. `notes`: `[[kind, text]]` beside the name, or a function that gets the group's rows as shown and returns them, with `kind` one of `late`, `warning` or empty.
-   `user`: a user whose leave (from `busy` in `get_calendar()`) shows as bands in the group row.

`get_calendar()` gives an object with these keys, each one optional:

-   `holidays`: `{ 'YYYY-MM-DD': {label, weekly_off} }`. Each day is off. `label` shows in the Day zoom, but not when `weekly_off` is true.
-   `covered`: `[{from, to}]`, the dates the holidays are loaded for. In these dates, a weekend that is not in `holidays` is a working day.
-   `off`: `{ task_id: [{from, to, label}] }`, a row's own days off; `label` only for leave. They are used in place of the shared ones when a drag counts working days.
-   `busy`: `{ user: [{from, to, label}] }`, leave shown in group rows with that `user`.

`on_select(task, info)`: use `set_selected()` here, not `render()`: a render under the pointer stops the double-click. `info.keyboard` is true when Enter or Space picked the row. A click on a bar gives no `info`. A click on a name also gives `info.on_show()`: call it after your panel opens, and it scrolls to the bar when the bar is off screen.

Methods:

-   `render({ keep_scroll, keep_rows, show })`: draws again. `keep_scroll` keeps the place; `show` is `{date, where}` to scroll to.
-   `set_tasks(tasks, { keep_rows })`: new tasks, keeping the place. With `keep_rows`, rows loaded above the ones on screen do not push them down.
-   `set_zoom(zoom)`: a new zoom; an unknown zoom is ignored.
-   `set_selected(id)`: marks a row as selected and shows its arrows.
-   `set_show_links(show)`: shows or hides all arrows.
-   `scroll_to(date, where, behavior, { rows })`: `where` is `start` (the date is 30% in from the left of the dates) or `center`; `behavior` is `auto` or `smooth`. With `rows: true`, it also scrolls down to the first row with a bar there, unless a row on screen has one. `rows` can also be the day that was asked for (`YYYY-MM-DD`): the row must have a bar on that day.
-   `show_date(date)`: scrolls to a date, and asks for its dates with `on_visible` when they are not drawn.
-   `destroy()`: removes the timeline and its listeners.

`STATES` lists the state keys in the order a colour key shows them; `texts` has their labels (`state_late`, `state_late_meaning` and so on).

To translate the timeline, give every text in `texts`. A text keeps its `{0}`, `{1}` places; the timeline fills them in.

Methods the Frappe desk also uses. They are supported for integrations, so a rename breaks Frappe: `can_reach`, `check_move`, `clashes_of`, `dates_at`, `edge_date`, `focus_first`, `focus_task`, `focused_part`, `has_whole_days`, `notes_of`, `order_notes`, `preview_of`, `shown`, `shows_dates`, `without_preview`, `restore_focus`, `format`, `format_days`, `format_range`, `index_by_id`, `is_drawn`, `is_off`, `own_off`, `working_day`, `working_days`, `late_of`, `late_html`, `late_status`, `max_days`, `overlaps`, `preview`, `set_preview`, `render_waiting`, `report_visible`, `on_scroll`, `reveal`, `rows`, `show_bars_at`, `show_first_bar`, `show_row`, `show_loading`, `show_links`, `update_size`, `zoom`.

The classes `.gantt-columns-button` and `.es-button` (with `data-icon-button`) are also hooks for the Frappe desk.

Open `timeline.html` after `pnpm run build` to try it.

## Development Setup

If you want to contribute enhancements or fixes:

1. Clone this repo.
2. `cd` into project directory.
3. Run `pnpm i` to install dependencies.
4. `pnpm run build` to build files - or `pnpm run dev` to build and watch for changes.
5. Open `index.html` in your browser.
6. Make your code changes and test them.

<br />
<br />
<div align="center" style="padding-top: 0.75rem;">
	<a href="https://frappe.io" target="_blank">
		<picture>
			<source media="(prefers-color-scheme: dark)" srcset="https://frappe.io/files/Frappe-white.png">
			<img src="https://frappe.io/files/Frappe-black.png" alt="Frappe Technologies" height="28"/>
		</picture>
	</a>
</div>
