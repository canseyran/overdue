.pragma library

// German date words for Parser.js (see languages/en.js for what each entry
// means). Written lowercase; "ä ö ü ß" and "ae oe ue ss" are folded together,
// so "nächsten", "naechsten" and "nachsten" all match.

function fold(word) {
  return word.replace(/ä|ae/g, "a").replace(/ö|oe/g, "o").replace(/ü|ue/g, "u").replace(/ß/g, "ss")
}

var LANGUAGE = {
  code: "de",
  name: "Deutsch",

  fold: fold,

  variants: {
    "nach mittag": "nachmittag",
    "nach mittags": "nachmittags",
    "vor mittag": "vormittag",
    "vor mittags": "vormittags",
    "heut": "heute",
    "über morgen": "übermorgen",
    "feier abend": "feierabend",
    "mitter nacht": "mitternacht"
  },

  // ------------------------------------------------------------- calendar

  weekdays: {
    sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5,
    samstag: 6, sonnabend: 6
  },
  weekdayAbbr: { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6 },
  weekdayPlural: null,
  // "montags": every Monday.
  weekdayRepeats: {
    sonntags: 0, montags: 1, dienstags: 2, mittwochs: 3, donnerstags: 4, freitags: 5,
    samstags: 6, sonnabends: 6
  },
  weekdayEnding: /(tag|tg|woch|abend)$/,

  months: {
    jan: 0, januar: 0, janner: 0, feb: 1, februar: 1, mar: 2, marz: 2, mrz: 2,
    apr: 3, april: 3, mai: 4, jun: 5, juni: 5, jul: 6, juli: 6, aug: 7, august: 7,
    sep: 8, sept: 8, september: 8, okt: 9, oktober: 9, nov: 10, november: 10,
    dez: 11, dezember: 11
  },
  monthsFull: {
    januar: 0, februar: 1, marz: 2, april: 3, mai: 4, juni: 5, juli: 6,
    august: 7, september: 8, oktober: 9, november: 10, dezember: 11
  },

  numbers: {
    ein: 1, eine: 1, einer: 1, einem: 1, einen: 1, eins: 1, zwei: 2, drei: 3,
    vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11,
    zwolf: 12, funfzehn: 15, zwanzig: 20, dreissig: 30, vierzig: 40, funfzig: 50
  },

  units: {
    m: "minute", min: "minute", minute: "minute", minuten: "minute",
    h: "hour", std: "hour", stunde: "hour", stunden: "hour",
    d: "day", tag: "day", tage: "day", tagen: "day",
    w: "week", wo: "week", woche: "week", wochen: "week",
    monat: "month", monate: "month", monaten: "month",
    j: "year", jahr: "year", jahre: "year", jahren: "year"
  },

  // "morgen" is tomorrow; it means the morning only after a date ("freitag
  // morgen") or after "heute" / "am" ("heute morgen", "am morgen").
  dayParts: {
    morgen: "morning", morgens: "morning", fruh: "morning", vormittag: "morning", vormittags: "morning",
    nachmittag: "afternoon", nachmittags: "afternoon",
    abend: "evening", abends: "evening",
    nacht: "night", nachts: "night"
  },

  // ----------------------------------------------------------------- times

  meridiem: false,
  // "15 Uhr", "um 9 Uhr", "17:30 Uhr", "17.30 Uhr".
  clockWord: "uhr",

  // ----------------------------------------------------------- small words

  prepositions: ["am", "bis", "um"],
  at: ["um", "gegen"],
  in: ["in"],
  inMonth: ["im"],
  next: ["nächste", "nächsten", "nächster", "nächstes"],
  this: ["diese", "diesen", "dieser", "dieses", "kommende", "kommenden", "kommender", "kommendes"],
  on: ["am"],
  every: ["jeden", "jede", "jedes", "alle"],
  // "jede zweite Woche".
  other: ["zweite", "zweiten"],
  of: [],
  the: [],
  // "am 20.", "zum 20.", "bis zum 20."
  monthDayLead: ["am", "zum", "den"],
  ordinal: /^(\d{1,2})\.$/,
  // "heute Abend", "heute Nachmittag".
  thisDayPart: ["heute"],
  // "am Abend", "in der Nacht".
  inDayPart: ["am", "in der"],

  // --------------------------------------------------------------- phrases

  today: ["heute"],
  // "heute Nacht" / "heute Abend" (thisDayPart) say it in German.
  tonight: [],
  tomorrow: ["morgen"],
  dayAfterTomorrow: ["übermorgen"],
  endOfDay: ["feierabend", "tagesende", "ende des tages", "nach feierabend", "nach der arbeit"],
  laterToday: ["später heute", "heute später"],
  later: ["später", "nachher"],

  nextWeek: ["nächste woche", "kommende woche"],
  nextMonth: ["nächsten monat", "kommenden monat"],
  nextYear: ["nächstes jahr", "kommendes jahr"],
  thisWeekend: ["am wochenende", "dieses wochenende", "kommendes wochenende"],
  nextWeekend: ["nächstes wochenende"],
  endOfWeek: ["ende der woche", "diese woche", "später diese woche", "im laufe der woche"],
  endOfMonth: ["ende des monats", "monatsende", "ende monat"],
  endOfYear: ["ende des jahres", "jahresende", "ende jahr"],

  noon: ["mittag", "mittags", "zu mittag"],
  noonAfter: [],
  midnight: ["mitternacht"],
  halfHour: ["einer halben stunde", "ner halben stunde", "halbe stunde"],

  daily: ["täglich"],
  weekly: ["wöchentlich"],
  monthly: ["monatlich"],
  yearly: ["jährlich"],
  weekdaysRepeat: ["werktags", "wochentags", "an werktagen", "jeden werktag"],

  none: ["keins", "keines", "kein datum", "ohne datum", "ohne"],

  fuzzyTomorrow: null,

  // ---------------------------------------------------------- writing back

  write: {
    today: "heute",
    tomorrow: "morgen",
    weekdays: ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"],
    months: ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"],
    dayMonth: "{day}. {month}",
    everyWeekday: "werktags",
    everyNamedDay: "jeden {weekday}",
    every: { day: "jeden tag", week: "jede woche", month: "jeden monat", year: "jedes jahr" },
    everyCount: "alle {count} {unit}",
    unitPlural: { day: "tage", week: "wochen", month: "monate", year: "jahre" }
  },

  samples: {
    quickAdd: "Rechnung senden freitag 10 uhr #arbeit",
    add: "Miete zahlen freitag 9 uhr #zuhause",
    due: "freitag 9 uhr",
    reschedule: "morgen 9 uhr",
    examples: "morgen 9 uhr, in 2h, keins"
  },

  // Now: Wednesday 25 November 2026, 10:00.
  examples: [
    ["heute", "2026-11-25 11:00"],
    ["heute abend", "2026-11-25 18:00"],
    ["heute nacht", "2026-11-25 21:00"],
    ["morgen 15 uhr", "2026-11-26 15:00"],
    ["morgen um 9", "2026-11-26 09:00"],
    ["morgen früh", "2026-11-26 09:00"],
    ["morgen abend", "2026-11-26 18:00"],
    ["übermorgen", "2026-11-27 09:00"],
    ["uebermorgen", "2026-11-27 09:00"],
    ["freitag um 5", "2026-11-27 17:00"],
    ["am freitag um 17:30 uhr", "2026-11-27 17:30"],
    ["fr 15 uhr", "2026-11-27 15:00"],
    ["freitag morgen", "2026-11-27 09:00"],
    ["nächsten freitag", "2026-12-04 09:00"],
    ["am nachmittag", "2026-11-25 14:00"],
    ["in 2 tagen", "2026-11-27 09:00"],
    ["in einer stunde", "2026-11-25 11:00"],
    ["in einer halben stunde", "2026-11-25 10:30"],
    ["in 2h", "2026-11-25 12:00"],
    ["feierabend", "2026-11-25 18:00"],
    ["später", "2026-11-25 12:00"],
    ["nachmittag", "2026-11-25 14:00"],
    ["nachmittags", "2026-11-25 14:00"],
    ["heute nach mittag", "2026-11-25 14:00"],
    ["heute nachmitag", "2026-11-25 14:00"],
    ["abends", "2026-11-25 18:00"],
    ["heut abend", "2026-11-25 18:00"],
    ["nach feierabend", "2026-11-25 18:00"],
    ["diese woche", "2026-11-27 09:00"],
    ["im laufe der woche", "2026-11-27 09:00"],
    ["bis feierabend", "2026-11-25 18:00"],
    ["nächste woche", "2026-11-30 09:00"],
    ["ende des monats", "2026-11-30 09:00"],
    ["am wochenende", "2026-11-28 09:00"],
    ["am 28.", "2026-11-28 09:00"],
    ["bis zum 28.", "2026-11-28 09:00"],
    ["25. dezember", "2026-12-25 09:00"],
    ["am 25. dez um 12", "2026-12-25 12:00"],
    ["25.12.", "2026-12-25 09:00"],
    ["im märz", "2027-03-01 09:00"],
    ["mittags", "2026-11-25 12:00"],
    ["montags 9 uhr", "2026-11-30 09:00", "week:1:1"],
    ["jeden montag", "2026-11-30 09:00", "week:1:1"],
    ["alle 2 wochen", "2026-11-26 09:00", "week:2"],
    ["jeden zweiten tag", "2026-11-26 09:00", "day:2"],
    ["werktags 8:30", "2026-11-26 08:30", "weekday"],
    ["monatlich", "2026-11-26 09:00", "month:1"],
    ["jedes jahr", "2026-11-26 09:00", "year:1"]
  ]
}
