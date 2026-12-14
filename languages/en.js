.pragma library

// English date words for Parser.js. Every word the parser understands in a
// language lives in one file like this; the parser itself knows no words.
// See README "Adding a language" and languages/de.js for a second example.
//
// Words are matched lowercased, after `fold` (if any) and with a trailing
// "," ";" "!" "?" or "." removed. Lists of phrases may hold several words
// ("day after tomorrow"); the longest phrase that fits wins.

var LANGUAGE = {
  code: "en",
  name: "English",

  // Spelling variants folded together before lookup, on both the typed
  // words and the lists below (German folds "ä" to "a"). null: none.
  fold: null,

  // Other ways to write a word, read as that word: split compounds and
  // common short forms. Slips in long words (day parts, month names) are
  // forgiven on top of this, so "aftrenoon" needs no entry.
  variants: {
    "after noon": "afternoon",
    "tonite": "tonight",
    "2nite": "tonight",
    "nite": "night",
    "2morrow": "tomorrow"
  },

  // ------------------------------------------------------------- calendar

  weekdays: {
    sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6
  },
  // Short names collide with ordinary words ("sun", "wed"), so they only
  // count after next / this / on / every, or next to a time ("fri 3pm").
  weekdayAbbr: {
    sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6
  },
  // A plural after "every" ("every mondays") is stripped by this.
  weekdayPlural: /s$/,
  // Words that alone mean "every <weekday>" (German "montags"). None here.
  weekdayRepeats: {},
  // A one-letter slip in a full weekday name is forgiven when the word keeps
  // this ending, so "sundae" stays a word.
  weekdayEnding: /(day|dya|dy)$/,

  months: {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
    may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8,
    september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
  },
  // Full names only: "in march" is a date, "march madness" stays words.
  monthsFull: {
    january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6,
    august: 7, september: 8, october: 9, november: 10, december: 11
  },

  numbers: {
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
    thirty: 30, fourty: 40, forty: 40, fifty: 50
  },

  units: {
    m: "minute", min: "minute", mins: "minute", minute: "minute", minutes: "minute",
    h: "hour", hr: "hour", hrs: "hour", hour: "hour", hours: "hour",
    d: "day", day: "day", days: "day",
    w: "week", wk: "week", wks: "week", week: "week", weeks: "week",
    mo: "month", month: "month", months: "month",
    y: "year", yr: "year", yrs: "year", year: "year", years: "year"
  },

  // Parts of the day, at the hours in settings. They count after a date
  // ("friday evening"), after `thisDayPart` / `inDayPart`, or as the line's
  // last word ("call mom afternoon": this afternoon).
  dayParts: { morning: "morning", afternoon: "afternoon", evening: "evening", night: "night" },

  // ----------------------------------------------------------------- times

  // "3 pm", "9 a.m.": a separate am / pm word after a number.
  meridiem: true,
  // A word after a clock time that belongs to it (German "15 Uhr"). null: none.
  clockWord: null,

  // ----------------------------------------------------------- small words

  // In front of any date phrase, and taken with it: "on friday", "by 25 dec".
  prepositions: ["on", "at", "by", "due"],
  // In front of a time: "at 9", "at 5" (1 to 6 read as the afternoon).
  at: ["at"],
  // In front of an offset: "in 2 days".
  in: ["in"],
  // In front of a full month name: "in march" (the 1st).
  inMonth: ["in"],
  // "next friday" (next week's), "next march".
  next: ["next"],
  // "this friday" (the coming one).
  this: ["this", "coming"],
  // "on friday".
  on: ["on"],
  // "every monday", "every 2 weeks".
  every: ["every", "each"],
  // "every other week".
  other: ["other"],
  // "25th of december".
  of: ["of"],
  // "the 25th of december": a word that may lead a date.
  the: ["the"],
  // "the 20th": a day of this month needs one of these in front.
  monthDayLead: ["the"],
  // ...and its number written as an ordinal, on the typed word.
  ordinal: /^(\d{1,2})(st|nd|rd|th)$/,
  // "this afternoon": today's, even once it has begun.
  thisDayPart: ["this"],
  // "in the morning": the next one.
  inDayPart: ["in the"],

  // --------------------------------------------------------------- phrases

  today: ["today"],
  tonight: ["tonight"],
  // Also forgives slips: `fuzzyTomorrow` below.
  tomorrow: ["tomorrow", "tmr", "tmrw"],
  dayAfterTomorrow: ["day after tomorrow", "the day after tomorrow"],
  // Today at the evening hour.
  endOfDay: ["eod", "end of day", "the end of day", "after work"],
  // "Later" hours from now (a setting), never past midnight.
  laterToday: ["later today"],
  // The same, but within the day (morning to evening hour), and only as the
  // line's last word: "call anna later", but "talk later about it" stays.
  later: ["later"],

  nextWeek: ["next week"],
  nextMonth: ["next month"],
  nextYear: ["next year"],
  thisWeekend: ["this weekend", "coming weekend", "the weekend"],
  nextWeekend: ["next weekend"],
  endOfWeek: ["eow", "end of week", "end of the week", "the end of week", "the end of the week",
    "this week", "later this week"],
  endOfMonth: ["eom", "end of month", "end of the month", "the end of month", "the end of the month"],
  endOfYear: ["eoy", "end of year", "end of the year", "the end of year", "the end of the year"],

  noon: ["noon", "midday", "lunchtime"],
  // Noon only after a date or "at" ("pack lunch box" stays words).
  noonAfter: ["lunch"],
  midnight: ["midnight"],
  // After "in".
  halfHour: ["half an hour"],

  daily: ["daily"],
  weekly: ["weekly"],
  monthly: ["monthly"],
  yearly: ["yearly", "annually"],
  weekdaysRepeat: ["weekdays", "workdays", "on weekdays", "on workdays",
    "every weekday", "every weekdays", "every workday", "every workdays",
    "each weekday", "each workday"],

  // The whole reschedule line, to remove a date ("none" always works).
  none: ["none"],

  // A long word for "tomorrow" that forgives two slips ("tommorow"), or null.
  fuzzyTomorrow: "tomorrow",

  // ---------------------------------------------------------- writing back

  // How the edit form's Due box writes a date. It must parse back to the same
  // moment (tests/languages.test.js checks that).
  write: {
    today: "today",
    tomorrow: "tomorrow",
    weekdays: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"],
    months: ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"],
    dayMonth: "{day} {month}",
    everyWeekday: "every weekday",
    everyNamedDay: "every {weekday}",
    every: { day: "every day", week: "every week", month: "every month", year: "every year" },
    everyCount: "every {count} {unit}",
    unitPlural: { day: "days", week: "weeks", month: "months", year: "years" }
  },

  // Sample input for placeholders and hints.
  samples: {
    quickAdd: "Send invoice friday 10am #work",
    add: "Pay rent friday 9am #home",
    due: "friday 9am",
    reschedule: "tomorrow 9am",
    examples: "tomorrow 9am, in 2h, none"
  },

  // Checked by tests/languages.test.js with "now" at Wednesday 25 November
  // 2026, 10:00, default settings. [phrase, due "YYYY-MM-DD HH:MM", repeat]
  examples: [
    ["today", "2026-11-25 11:00"],
    ["tonight", "2026-11-25 21:00"],
    ["tomorrow 3pm", "2026-11-26 15:00"],
    ["tmrw 9", "2026-11-26 09:00"],
    ["day after tomorrow", "2026-11-27 09:00"],
    ["friday at 5", "2026-11-27 17:00"],
    ["fri 3pm", "2026-11-27 15:00"],
    ["next friday", "2026-12-04 09:00"],
    ["this afternoon", "2026-11-25 14:00"],
    ["in the morning", "2026-11-26 09:00"],
    ["in 2 days", "2026-11-27 09:00"],
    ["in 2h", "2026-11-25 12:00"],
    ["in half an hour", "2026-11-25 10:30"],
    ["+1d", "2026-11-26 09:00"],
    ["later", "2026-11-25 12:00"],
    ["afternoon", "2026-11-25 14:00"],
    ["this after noon", "2026-11-25 14:00"],
    ["this aftrenoon", "2026-11-25 14:00"],
    ["tonite", "2026-11-25 21:00"],
    ["after work", "2026-11-25 18:00"],
    ["this week", "2026-11-27 09:00"],
    ["later this week", "2026-11-27 09:00"],
    ["eod", "2026-11-25 18:00"],
    ["next week", "2026-11-30 09:00"],
    ["end of month", "2026-11-30 09:00"],
    ["this weekend", "2026-11-28 09:00"],
    ["the 28th", "2026-11-28 09:00"],
    ["25 dec", "2026-12-25 09:00"],
    ["dec 25 at noon", "2026-12-25 12:00"],
    ["25.12.", "2026-12-25 09:00"],
    ["in march", "2027-03-01 09:00"],
    ["every monday 9am", "2026-11-30 09:00", "week:1:1"],
    ["every 2 weeks", "2026-11-26 09:00", "week:2"],
    ["every other day", "2026-11-26 09:00", "day:2"],
    ["weekdays 8:30", "2026-11-26 08:30", "weekday"],
    ["monthly", "2026-11-26 09:00", "month:1"]
  ]
}
