.pragma library
.import "languages/en.js" as English
.import "languages/de.js" as German

// Natural-language task parser for Overdue. Pure JavaScript with no QML
// dependency, so the shell loads it as a QML library and the tests load it
// under Node or Bun (tests/load.js strips the pragma and follows .import).
//
//   parse("call mom tomorrow 3pm #family !1", new Date())
//   -> { title: "call mom", dueAt: <ms>, hasTime: true, recur: null,
//        tags: ["family"], priority: 1, matched: [...] }
//
// The parser knows no words itself: every word of a language lives in
// languages/<code>.js, picked with the "language" option. Adding a language
// is a new file there and one line in LANGUAGES below (README, "Adding a
// language").
//
// The phrase is read word by word. At each word every matcher is tried; one
// that recognises a date, time, offset or recurrence consumes its words, and
// whatever is left over becomes the title. Each kind of slot (date, time,
// offset, recurrence) is filled once: a second "tomorrow" stays in the title.
// Words wrapped in double quotes are never parsed ("read \"Monday\" book").

// Every language the parser reads, by its code (the "language" setting).
var LANGUAGES = {
  en: English.LANGUAGE,
  de: German.LANGUAGE
}

var MINUTE_MS = 60000
var HOUR_MS = 3600000
var DAY_MS = 86400000

var DEFAULTS = {
  language: "en",
  morningHour: 9,
  afternoonHour: 14,
  eveningHour: 18,
  nightHour: 21,
  // The time a task gets when it has a date but no time ("tomorrow").
  defaultHour: 9,
  // "at 1" to "at 6" mean the afternoon (13:00-18:00).
  bareHoursPm: true,
  // The first day of the week, for "next week" and "next friday":
  // "monday" or "sunday".
  weekStart: "monday",
  // What "end of week" means: "friday", or "last" (the week's last day).
  endOfWeek: "friday",
  // "call anna later": this many hours from now, within the day (see resolve).
  laterHours: 2
}

function options(opts) {
  var out = {}
  for (var k in DEFAULTS) out[k] = DEFAULTS[k]
  if (opts) for (var key in opts) if (opts[key] !== undefined && opts[key] !== null) out[key] = opts[key]
  return out
}

// ------------------------------------------------------------ languages
//
// A language file is plain data. It is compiled once: every word and phrase
// folded and split into words, every table keyed by folded words.

var compiledLanguages = {}

var PHRASE_KEYS = ["prepositions", "at", "in", "inMonth", "next", "this", "on", "every", "other", "of",
  "the", "monthDayLead", "thisDayPart", "inDayPart", "today", "tonight", "tomorrow", "dayAfterTomorrow",
  "endOfDay", "laterToday", "later", "nextWeek", "nextMonth", "nextYear", "thisWeekend", "nextWeekend",
  "endOfWeek", "endOfMonth", "endOfYear", "noon", "noonAfter", "midnight", "halfHour", "daily", "weekly",
  "monthly", "yearly", "weekdaysRepeat", "none"]
var TABLE_KEYS = ["weekdays", "weekdayAbbr", "weekdayRepeats", "months", "monthsFull", "numbers", "units", "dayParts"]

function languageFor(code) {
  var key = LANGUAGES[code] ? code : "en"
  if (compiledLanguages[key]) return compiledLanguages[key]
  var source = LANGUAGES[key]
  var foldWord = typeof source.fold === "function" ? source.fold : function(word) { return word }
  var lang = { code: key, source: source, fold: foldWord }
  PHRASE_KEYS.forEach(function(name) {
    lang[name] = (source[name] || []).map(function(phrase) {
      return String(phrase).toLowerCase().split(/\s+/).map(foldWord)
    })
  })
  TABLE_KEYS.forEach(function(name) {
    var table = {}
    var given = source[name] || {}
    for (var word in given) table[foldWord(word.toLowerCase())] = given[word]
    lang[name] = table
  })
  lang.weekdayPlural = source.weekdayPlural || null
  lang.weekdayEnding = source.weekdayEnding || null
  lang.meridiem = source.meridiem === true
  lang.clockWord = source.clockWord ? foldWord(source.clockWord) : null
  lang.ordinal = source.ordinal || null
  lang.fuzzyTomorrow = source.fuzzyTomorrow ? foldWord(source.fuzzyTomorrow) : null
  // "after noon" -> afternoon: each variant as words, and what it stands for.
  lang.variants = []
  var variants = source.variants || {}
  for (var written in variants)
    lang.variants.push({ words: written.toLowerCase().split(/\s+/).map(foldWord), word: foldWord(String(variants[written]).toLowerCase()) })
  // Long words whose slips are forgiven ("aftrenoon", "nachmitag").
  lang.forgiving = Object.keys(lang.dayParts).concat(Object.keys(lang.monthsFull)).filter(function(word) { return word.length >= 8 })
  compiledLanguages[key] = lang
  return lang
}

// The codes and names of every language, for settings and tests.
function languages() {
  return Object.keys(LANGUAGES).map(function(code) { return { code: code, name: LANGUAGES[code].name } })
}

// Sample input in the chosen language ("quickAdd", "add", "due",
// "reschedule", "examples"), for placeholders and hints.
function sample(key, opts) {
  var lang = languageFor(options(opts).language)
  return (lang.source.samples && lang.source.samples[key]) || LANGUAGES.en.samples[key] || ""
}

// Whether a reschedule line asks to remove the date: "none" in any
// language, or the language's own words.
function isNone(text, opts) {
  var lang = languageFor(options(opts).language)
  var tokens = tokenize(text, lang)
  if (tokens.length === 1 && tokens[0].word === "none") return true
  return tokens.length > 0 && phraseLen(tokens, 0, lang.none) === tokens.length
}

// ------------------------------------------------------------ date helpers
function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date, count) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count,
    date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds())
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate()
}

function addMonths(date, count) {
  var year = date.getFullYear()
  var monthIndex = date.getMonth() + count
  var targetYear = year + Math.floor(monthIndex / 12)
  var targetMonth = ((monthIndex % 12) + 12) % 12
  var dayOfMonth = Math.min(date.getDate(), daysInMonth(targetYear, targetMonth))
  return new Date(targetYear, targetMonth, dayOfMonth,
    date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds())
}

function atTime(date, hour, minute) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute || 0, 0, 0)
}

function nextFullHour(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours() + 1, 0, 0, 0)
}

function isWeekend(date) {
  var weekday = date.getDay()
  return weekday === 0 || weekday === 6
}

// The start of the week a day falls in, for a week starting on weekday
// `first` (1 = Monday, 0 = Sunday). "next friday" is the Friday of next week.
function weekStartOf(date, first) {
  var day = startOfDay(date)
  return addDays(day, -((day.getDay() - first + 7) % 7))
}


// --------------------------------------------------------------- tokenizing

function normalize(raw) {
  return String(raw).toLowerCase().replace(/[,;!?]+$/, "").replace(/\.$/, "")
}

// Variants and slips: "after noon" becomes one word "afternoon" (its raw
// text kept for the title), "aftrenoon" reads as "afternoon".
function readVariants(tokens, lang) {
  var out = []
  for (var i = 0; i < tokens.length; i++) {
    var token = tokens[i]
    var merged = null
    for (var v = 0; v < lang.variants.length && !merged; v++) {
      var variant = lang.variants[v]
      if (phraseLen(tokens, i, [variant.words]) !== variant.words.length) continue
      merged = { raw: tokens.slice(i, i + variant.words.length).map(function(t) { return t.raw }).join(" "),
                 lower: variant.word, word: variant.word, protect: false, used: false, span: variant.words.length }
    }
    if (merged) { out.push(merged); i += merged.span - 1; continue }
    if (!token.protect && token.word.length >= 7 && !isKnownWord(lang, token.word)) {
      for (var f = 0; f < lang.forgiving.length; f++) {
        var target = lang.forgiving[f]
        var budget = target.length >= 10 ? 2 : 1
        if (target.charAt(0) === token.word.charAt(0) && editDistance(token.word, target, budget) <= budget) {
          token.word = target
          break
        }
      }
    }
    out.push(token)
  }
  return out
}

function isKnownWord(lang, word) {
  return lang.dayParts[word] !== undefined || lang.monthsFull[word] !== undefined || lang.months[word] !== undefined
    || lang.weekdays[word] !== undefined || lang.weekdayRepeats[word] !== undefined || lang.units[word] !== undefined
}

function tokenize(input, lang) {
  var raw = String(input || "").trim().split(/\s+/).filter(function(word) { return word.length > 0 })
  var tokens = []
  var quoted = false
  for (var i = 0; i < raw.length; i++) {
    var word = raw[i]
    var startsQuote = !quoted && word.charAt(0) === "\""
    if (startsQuote) quoted = true
    var protect = quoted
    var endsQuote = quoted && word.length > (startsQuote ? 1 : 0) && word.charAt(word.length - 1) === "\""
    var text = word
    if (startsQuote) text = text.slice(1)
    if (endsQuote) { text = text.slice(0, -1); quoted = false }
    tokens.push({ raw: text, lower: lang.fold(String(word).toLowerCase()), word: lang.fold(normalize(word)), protect: protect, used: false })
  }
  return readVariants(tokens, lang)
}

function wordAt(tokens, i) {
  var token = tokens[i]
  return token && !token.protect ? token.word : null
}

function lowerAt(tokens, i) {
  var token = tokens[i]
  return token && !token.protect ? token.lower : null
}

// The length of the longest phrase of `phrases` (lists of folded words) that
// starts at token i, or 0. The language's long word for "tomorrow" also
// matches its slips ("day after tommorow").
function phraseLen(tokens, i, phrases, lang) {
  var best = 0
  for (var p = 0; p < (phrases || []).length; p++) {
    var phrase = phrases[p]
    if (phrase.length <= best) continue
    var fits = true
    for (var k = 0; k < phrase.length && fits; k++) {
      var word = wordAt(tokens, i + k)
      if (word === phrase[k]) continue
      fits = !!(lang && lang.fuzzyTomorrow && phrase[k] === lang.fuzzyTomorrow && isTomorrow(lang, word))
    }
    if (fits) best = phrase.length
  }
  return best
}

function numberOf(lang, word) {
  if (/^\d+$/.test(word || "")) return parseInt(word, 10)
  if (word && lang.numbers[word] !== undefined) return lang.numbers[word]
  return null
}

function weekdayOf(lang, word, allowAbbr) {
  if (!word) return null
  if (lang.weekdays[word] !== undefined) return lang.weekdays[word]
  if (lang.weekdayPlural) {
    var single = word.replace(lang.weekdayPlural, "") // "mondays" in "every mondays"
    if (lang.weekdays[single] !== undefined) return lang.weekdays[single]
  }
  if (allowAbbr && lang.weekdayAbbr[word] !== undefined) return lang.weekdayAbbr[word]
  return fuzzyWeekday(lang, word)
}

// ------------------------------------------------------------------ typos
//
// Quick add is typed fast, so the words that carry a date forgive a slip:
// "tommorow", "wednsday", "firday". Only long, distinctive words get this,
// with a small edit budget, so ordinary words never turn into dates.

// Edits (insert, delete, substitute, swap two neighbours) between a and b,
// giving up once it exceeds max.
function editDistance(source, target, max) {
  if (Math.abs(source.length - target.length) > max) return max + 1
  var rowBeforeLast = null
  var lastRow = []
  for (var j = 0; j <= target.length; j++) lastRow.push(j)
  for (var i = 1; i <= source.length; i++) {
    var row = [i]
    var rowMin = i
    for (var k = 1; k <= target.length; k++) {
      var cost = source.charAt(i - 1) === target.charAt(k - 1) ? 0 : 1
      var edits = Math.min(lastRow[k] + 1, row[k - 1] + 1, lastRow[k - 1] + cost)
      if (rowBeforeLast && i > 1 && k > 1 && source.charAt(i - 1) === target.charAt(k - 2) && source.charAt(i - 2) === target.charAt(k - 1))
        edits = Math.min(edits, rowBeforeLast[k - 2] + 1)
      row.push(edits)
      if (edits < rowMin) rowMin = edits
    }
    if (rowMin > max) return max + 1
    rowBeforeLast = lastRow
    lastRow = row
  }
  return lastRow[target.length]
}

function isTomorrow(lang, word) {
  if (!word) return false
  for (var i = 0; i < lang.tomorrow.length; i++) if (lang.tomorrow[i].length === 1 && lang.tomorrow[i][0] === word) return true
  var target = lang.fuzzyTomorrow
  if (!target) return false
  return word.length >= 6 && word.charAt(0) === target.charAt(0) && editDistance(word, target, 2) <= 2
}

// One slip in a full weekday name. It must start with the right letter and
// keep the language's ending (English "-day", or the slips "dya" / "dy"), so
// "sundae" and a plural "thursdays" in a title stay words.
function fuzzyWeekday(lang, word) {
  if (!word || word.length < 5 || !lang.weekdayEnding) return null
  if (!lang.weekdayEnding.test(word)) return null
  for (var name in lang.weekdays) {
    if (name.charAt(0) === word.charAt(0) && editDistance(word, name, 1) <= 1) return lang.weekdays[name]
  }
  return null
}

function dayNumber(word) {
  var match = /^(\d{1,2})(st|nd|rd|th)?$/.exec(word || "")
  if (!match) return null
  var day = parseInt(match[1], 10)
  return day >= 1 && day <= 31 ? day : null
}

function yearNumber(word) {
  return /^\d{4}$/.test(word || "") ? parseInt(word, 10) : null
}

// "3pm", "3:30pm", "15:00", "3.30pm", "9am"; with a meridiem word "3 pm";
// with a clock word "15 uhr", "17.30 uhr". Returns {hour, minute, len,
// plain} or null; plain: written without am / pm (so "at 5:30" may read as
// the afternoon).
function clockTime(lang, word, next) {
  if (!word) return null
  var match = /^(\d{1,2})(?:[:.](\d{2}))?(am|pm|a|p)$/.exec(word)
  if (match) return twelveHour(parseInt(match[1], 10), match[2] ? parseInt(match[2], 10) : 0, match[3])
  var meridiemNext = lang.meridiem && next && /^(am|pm|a\.m|p\.m)$/.test(next)
  var clockNext = !!(lang.clockWord && next === lang.clockWord)
  match = /^(\d{1,2}):(\d{2})$/.exec(word) || (clockNext ? /^(\d{1,2})\.(\d{2})$/.exec(word) : null)
  if (match) {
    var hour = parseInt(match[1], 10)
    var minute = parseInt(match[2], 10)
    if (meridiemNext) {
      var time = twelveHour(hour, minute, next.charAt(0))
      if (time) time.len = 2
      return time
    }
    return hour <= 23 && minute <= 59 ? { hour: hour, minute: minute, len: clockNext ? 2 : 1, plain: true } : null
  }
  match = /^(\d{1,2})$/.exec(word)
  if (match && meridiemNext) {
    var bareTime = twelveHour(parseInt(match[1], 10), 0, next.charAt(0))
    if (bareTime) bareTime.len = 2
    return bareTime
  }
  if (match && clockNext && parseInt(match[1], 10) <= 23) return { hour: parseInt(match[1], 10), minute: 0, len: 2, plain: true }
  return null
}

function twelveHour(hour12, minute, suffix) {
  if (hour12 < 1 || hour12 > 12 || minute > 59) return null
  var pm = suffix.charAt(0) === "p"
  var hour24 = hour12 % 12 + (pm ? 12 : 0)
  return { hour: hour24, minute: minute, len: 1 }
}

// "at 5", "at 5:30": 1 to 6 read as the afternoon unless turned off.
function afternoonHour(state, hour) {
  return state.opts.bareHoursPm !== false && hour >= 1 && hour <= 6 ? hour + 12 : hour
}

// ----------------------------------------------------------------- matchers
//
// Each matcher looks at tokens from index i and returns
// { len, slot, value } when it recognises a phrase, or null. A slot already
// taken leaves the words in the title. `state.lang` is the compiled language.

function setSlot(state, slot, value) {
  if (state[slot]) return false
  state[slot] = value
  return true
}

function matchRecurrence(tokens, i, state) {
  var lang = state.lang
  var first = wordAt(tokens, i)
  if (first === null) return null
  var len
  if ((len = phraseLen(tokens, i, lang.weekdaysRepeat))) return { len: len, slot: "recur", value: { unit: "weekday", every: 1 } }
  if ((len = phraseLen(tokens, i, lang.daily))) return { len: len, slot: "recur", value: { unit: "day", every: 1 } }
  if ((len = phraseLen(tokens, i, lang.weekly))) return { len: len, slot: "recur", value: { unit: "week", every: 1 } }
  if ((len = phraseLen(tokens, i, lang.monthly))) return { len: len, slot: "recur", value: { unit: "month", every: 1 } }
  if ((len = phraseLen(tokens, i, lang.yearly))) return { len: len, slot: "recur", value: { unit: "year", every: 1 } }
  if (lang.weekdayRepeats[first] !== undefined)
    return { len: 1, slot: "recur", value: { unit: "week", every: 1, weekday: lang.weekdayRepeats[first] } }

  var lead = phraseLen(tokens, i, lang.every)
  if (!lead) return null
  var at = i + lead
  var second = wordAt(tokens, at)
  if (second === null) return null

  var weekday = weekdayOf(lang, second, true)
  if (weekday !== null) return { len: lead + 1, slot: "recur", value: { unit: "week", every: 1, weekday: weekday } }

  if (lang.dayParts[second]) return { len: lead + 1, slot: "recur", value: { unit: "day", every: 1 }, dayPart: lang.dayParts[second] }

  var every = 1
  var unitAt = at
  var other = phraseLen(tokens, at, lang.other)
  if (other) {
    every = 2
    unitAt = at + other
  } else {
    var count = numberOf(lang, second)
    if (count !== null) {
      if (count < 1) return null
      every = count
      unitAt = at + 1
    }
  }
  var unit = lang.units[wordAt(tokens, unitAt)]
  // Minute and hour repeats are not tasks; that is what nagging is for.
  if (!unit || unit === "minute" || unit === "hour") return null
  return { len: unitAt - i + 1, slot: "recur", value: { unit: unit, every: every } }
}

// "20m", "2h", "3d", "1w": after "in", after "+", or as the whole line.
var COMPACT_OFFSET = /^(\d+)(m|min|mins|h|hr|hrs|d|w|wk)$/
var COMPACT_UNITS = { m: "minute", min: "minute", mins: "minute", h: "hour", hr: "hour", hrs: "hour", d: "day", w: "week", wk: "week" }

function compactOffset(word) {
  var compact = COMPACT_OFFSET.exec(word || "")
  return compact ? { count: parseInt(compact[1], 10), unit: COMPACT_UNITS[compact[2]] } : null
}

function matchOffset(tokens, i, state) {
  var lang = state.lang
  // "+2h", "+1d": a plus never starts an ordinary word.
  var plus = /^\+(.+)$/.exec(wordAt(tokens, i) || "")
  if (plus && compactOffset(plus[1])) return { len: 1, slot: "offset", value: compactOffset(plus[1]) }

  var lead = phraseLen(tokens, i, lang.in)
  if (!lead) return null
  var at = i + lead
  var second = wordAt(tokens, at)
  if (second === null) return null

  if (compactOffset(second)) return { len: lead + 1, slot: "offset", value: compactOffset(second) }

  // "in half an hour"
  var half = phraseLen(tokens, at, lang.halfHour)
  if (half) return { len: lead + half, slot: "offset", value: { count: 30, unit: "minute" } }

  var count = numberOf(lang, second)
  if (count === null) return null
  var unit = lang.units[wordAt(tokens, at + 1)]
  if (!unit) return null
  return { len: lead + 2, slot: "offset", value: { count: count, unit: unit } }
}

function matchRelativeDay(tokens, i, state) {
  var lang = state.lang
  if (wordAt(tokens, i) === null) return null
  var len
  // End of day: the evening hour, today.
  if ((len = phraseLen(tokens, i, lang.endOfDay)))
    return { len: len, slot: "date", value: { kind: "rel", days: 0 }, dayPart: "evening", today: true }
  // "later today": laterHours from now, never past midnight.
  if ((len = phraseLen(tokens, i, lang.laterToday))) return { len: len, slot: "offset", value: { later: "today" } }
  // "call anna later": laterHours from now, within the day. Only as the
  // line's last word (tags may follow), so "later this week" or "talk later
  // about it" keep their words.
  if ((len = phraseLen(tokens, i, lang.later)) && lastWord(tokens, i + len - 1)) return { len: len, slot: "offset", value: { later: "day" } }
  // "this afternoon" is today's, even once it has begun (see resolve).
  len = phraseLen(tokens, i, lang.thisDayPart)
  if (len && lang.dayParts[wordAt(tokens, i + len)])
    return { len: len + 1, slot: "dayPart", value: lang.dayParts[wordAt(tokens, i + len)], today: true }
  if ((len = phraseLen(tokens, i, lang.tonight))) return { len: len, slot: "date", value: { kind: "rel", days: 0 }, dayPart: "night" }
  if ((len = phraseLen(tokens, i, lang.dayAfterTomorrow, lang))) return { len: len, slot: "date", value: { kind: "rel", days: 2 } }
  if ((len = phraseLen(tokens, i, lang.today))) return { len: len, slot: "date", value: { kind: "rel", days: 0 } }
  if (isTomorrow(lang, wordAt(tokens, i))) return { len: 1, slot: "date", value: { kind: "rel", days: 1 } }
  if ((len = phraseLen(tokens, i, lang.tomorrow))) return { len: len, slot: "date", value: { kind: "rel", days: 1 } }
  return null
}

// Periods: "next year", "next march" / "in march" (the 1st), "end of (the)
// week|month|year", weekends, next week and month. Month names alone stay
// words ("march madness").
function matchPeriod(tokens, i, state) {
  var lang = state.lang
  if (wordAt(tokens, i) === null) return null
  var len
  if ((len = phraseLen(tokens, i, lang.nextYear))) return { len: len, slot: "date", value: { kind: "nextyear" } }
  if ((len = phraseLen(tokens, i, lang.nextWeek))) return { len: len, slot: "date", value: { kind: "nextweek" } }
  if ((len = phraseLen(tokens, i, lang.nextMonth))) return { len: len, slot: "date", value: { kind: "nextmonth" } }
  if ((len = phraseLen(tokens, i, lang.nextWeekend))) return { len: len, slot: "date", value: { kind: "weekend", next: true } }
  if ((len = phraseLen(tokens, i, lang.thisWeekend))) return { len: len, slot: "date", value: { kind: "weekend", next: false } }
  if ((len = phraseLen(tokens, i, lang.endOfWeek))) return { len: len, slot: "date", value: { kind: "end", unit: "week" } }
  if ((len = phraseLen(tokens, i, lang.endOfMonth))) return { len: len, slot: "date", value: { kind: "end", unit: "month" } }
  if ((len = phraseLen(tokens, i, lang.endOfYear))) return { len: len, slot: "date", value: { kind: "end", unit: "year" } }

  var next = phraseLen(tokens, i, lang.next)
  var lead = next || phraseLen(tokens, i, lang.inMonth)
  if (lead && lang.monthsFull[wordAt(tokens, i + lead)] !== undefined)
    return { len: lead + 1, slot: "date", value: { kind: "monthStart", month: lang.monthsFull[wordAt(tokens, i + lead)], next: !!next } }
  return null
}

function matchWeekday(tokens, i, state, prevUsed) {
  var lang = state.lang
  var first = wordAt(tokens, i)
  if (first === null) return null

  var next = phraseLen(tokens, i, lang.next)
  var lead = next || phraseLen(tokens, i, lang.this) || phraseLen(tokens, i, lang.on)
  if (lead) {
    var named = wordAt(tokens, i + lead)
    var weekday = named === null ? null
      : lang.weekdays[named] !== undefined ? lang.weekdays[named]
      : lang.weekdayAbbr[named] !== undefined ? lang.weekdayAbbr[named]
      : fuzzyWeekday(lang, named)
    if (weekday !== null) return { len: lead + 1, slot: "date", value: { kind: "weekday", weekday: weekday, next: !!next } }
  }
  var plain = lang.weekdays[first] !== undefined ? lang.weekdays[first] : fuzzyWeekday(lang, first)
  if (plain !== null) return { len: 1, slot: "date", value: { kind: "weekday", weekday: plain, next: false } }
  // "fri 3pm", "3pm fri": a short name next to a time is a day, not a word.
  if (lang.weekdayAbbr[first] !== undefined && (clockTime(lang, wordAt(tokens, i + 1), wordAt(tokens, i + 2)) || (state.lastSlot === "time" && prevUsed)))
    return { len: 1, slot: "date", value: { kind: "weekday", weekday: lang.weekdayAbbr[first], next: false } }
  return null
}

function matchAbsoluteDate(tokens, i, state) {
  var lang = state.lang
  var first = wordAt(tokens, i)
  var rawFirst = lowerAt(tokens, i)
  if (first === null) return null

  // "the 25th of december": "the" goes with the date.
  var the = phraseLen(tokens, i, lang.the)
  if (the && dayNumber(wordAt(tokens, i + the)) !== null) {
    var afterThe = matchAbsoluteDate(tokens, i + the, state)
    if (afterThe && afterThe.value.kind === "abs") { afterThe.len += the; return afterThe }
  }

  // "the 20th", "am 20.": that day of this month, or the next month that has
  // it. The lead word and the ordinal are both needed, so "20th anniversary"
  // stays words.
  var monthLead = phraseLen(tokens, i, lang.monthDayLead)
  var ordinal = monthLead && lang.ordinal ? lang.ordinal.exec(lowerAt(tokens, i + monthLead) || "") : null
  if (ordinal && lang.months[wordAt(tokens, i + monthLead + 1)] === undefined && !phraseLen(tokens, i + monthLead + 1, lang.of)) {
    var dayOfMonth = parseInt(ordinal[1], 10)
    if (dayOfMonth >= 1 && dayOfMonth <= 31) return { len: monthLead + 1, slot: "date", value: { kind: "monthDay", day: dayOfMonth } }
  }

  // 2026-12-25
  var iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(first)
  if (iso) return dateResult(1, parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10), true)

  // 25.12. and 25.12.2026 (the trailing dot keeps "3.5" first number)
  var dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})?[,;]?$/.exec(rawFirst)
  if (dotted) {
    var dottedYear = dotted[3] ? parseInt(dotted[3], 10) : null
    if (dottedYear !== null && dottedYear < 100) dottedYear += 2000
    return dateResult(1, dottedYear, parseInt(dotted[2], 10) - 1, parseInt(dotted[1], 10), dottedYear !== null)
  }

  // 25 dec, 25th of december, 25 dec 2026, 25. dezember
  var day = dayNumber(first)
  if (day !== null) {
    var monthAt = 1 + phraseLen(tokens, i + 1, lang.of)
    var month = lang.months[wordAt(tokens, i + monthAt)]
    if (month !== undefined) {
      var year = yearNumber(wordAt(tokens, i + monthAt + 1))
      return dateResult(monthAt + 1 + (year !== null ? 1 : 0), year, month, day, year !== null)
    }
  }

  // dec 25, december 25th, dec 25 2026
  var monthFirst = lang.months[first]
  if (monthFirst !== undefined) {
    var monthDay = dayNumber(wordAt(tokens, i + 1))
    if (monthDay !== null) {
      var monthDayYear = yearNumber(wordAt(tokens, i + 2))
      return dateResult(2 + (monthDayYear !== null ? 1 : 0), monthDayYear, monthFirst, monthDay, monthDayYear !== null)
    }
  }
  return null
}

function dateResult(len, year, month, day, yearGiven) {
  if (month < 0 || month > 11 || day < 1) return null
  var checkYear = year !== null ? year : 2000 // leap year, so 29 feb passes
  if (day > daysInMonth(checkYear, month)) return null
  return { len: len, slot: "date", value: { kind: "abs", year: year, month: month, day: day, yearGiven: yearGiven } }
}

function matchTime(tokens, i, state, prevUsed) {
  var lang = state.lang
  var first = wordAt(tokens, i)
  if (first === null) return null
  var len
  var noon = { hour: 12, minute: 0 }
  var midnight = { hour: 23, minute: 59 }

  if ((len = phraseLen(tokens, i, lang.noon))) return { len: len, slot: "time", value: noon }
  // "lunch" alone is a word ("pack lunch box"); after "at" or a date it is noon.
  if (prevUsed && (len = phraseLen(tokens, i, lang.noonAfter))) return { len: len, slot: "time", value: noon }
  if ((len = phraseLen(tokens, i, lang.midnight))) return { len: len, slot: "time", value: midnight }

  var at = phraseLen(tokens, i, lang.at)
  if (at) {
    var after = i + at
    if ((len = phraseLen(tokens, after, lang.noon) || phraseLen(tokens, after, lang.noonAfter))) return { len: at + len, slot: "time", value: noon }
    if ((len = phraseLen(tokens, after, lang.midnight))) return { len: at + len, slot: "time", value: midnight }
    var second = wordAt(tokens, after)
    var time = clockTime(lang, second, wordAt(tokens, after + 1))
    // "at 5:30" and "um 5 Uhr" read like "at 5": the afternoon.
    if (time) return { len: at + time.len, slot: "time", value: { hour: time.plain ? afternoonHour(state, time.hour) : time.hour, minute: time.minute } }
    var bare = /^(\d{1,2})$/.exec(second || "")
    if (bare) {
      var hour = parseInt(bare[1], 10)
      if (hour > 23) return null
      return { len: at + 1, slot: "time", value: { hour: afternoonHour(state, hour), minute: 0 } }
    }
    return null
  }

  var clock = clockTime(lang, first, wordAt(tokens, i + 1))
  if (clock) return { len: clock.len, slot: "time", value: { hour: clock.hour, minute: clock.minute } }

  // "tmrw 9", "friday 5": a bare hour right after a date, as the line's last
  // word (tags may follow), reads like "at 9". Elsewhere a number stays a
  // word: "tomorrow 3 apples".
  var bareHour = /^(\d{1,2})$/.exec(first)
  if (bareHour && prevUsed && state.lastSlot === "date" && lastWord(tokens, i)) {
    var hourOfDay = parseInt(bareHour[1], 10)
    if (hourOfDay > 23) return null
    return { len: 1, slot: "time", value: { hour: afternoonHour(state, hourOfDay), minute: 0 } }
  }

  // Day parts read as a time only next to a date, after "in the", or as the
  // last word, so "morning run" stays a title.
  len = phraseLen(tokens, i, lang.inDayPart)
  if (len && lang.dayParts[wordAt(tokens, i + len)]) return { len: len + 1, slot: "dayPart", value: lang.dayParts[wordAt(tokens, i + len)] }
  if (lang.dayParts[first] && prevUsed) return { len: 1, slot: "dayPart", value: lang.dayParts[first] }
  // "call mom afternoon": the line's last word, today's (as "this afternoon").
  if (lang.dayParts[first] && lastWord(tokens, i)) return { len: 1, slot: "dayPart", value: lang.dayParts[first], today: true }
  return null
}

// Whether only tags and a priority follow token i.
function lastWord(tokens, i) {
  for (var k = i + 1; k < tokens.length; k++) if (!/^(#\S+|![1-3])$/.test(tokens[k].raw) || tokens[k].protect) return false
  return true
}

function matchMeta(tokens, i) {
  var token = tokens[i]
  if (!token || token.protect) return null
  var raw = token.raw
  var tag = /^#([^\s#]+?)[,;.!?]*$/.exec(raw)
  if (tag && tag[1].length > 0) return { len: 1, slot: "tags", value: tag[1].toLowerCase() }
  var prio = /^!([1-3])$/.exec(raw)
  if (prio) return { len: 1, slot: "priority", value: parseInt(prio[1], 10) }
  return null
}

var MATCHERS = [matchMeta, matchRecurrence, matchOffset, matchRelativeDay, matchPeriod, matchWeekday, matchAbsoluteDate, matchTime]

function applyMatch(state, match) {
  if (match.slot === "tags") {
    if (state.tags.indexOf(match.value) === -1) state.tags.push(match.value)
    state.lastSlot = "tags"
    return true
  }
  if (!setSlot(state, match.slot, match.value)) return false
  if (match.dayPart && !state.dayPart) state.dayPart = match.dayPart
  if (match.today) state.today = true
  state.lastSlot = match.slot
  return true
}

// ------------------------------------------------------------------ parsing

// Everything after the first " -- " is the task's description, kept as
// written and never read for dates: "call bank tomorrow -- ask about the fee".
function splitDescription(input) {
  var text = String(input || "")
  var separator = /(^|\s)--(\s|$)/.exec(text)
  if (!separator) return { line: text, description: "" }
  return { line: text.slice(0, separator.index), description: text.slice(separator.index + separator[0].length).trim() }
}

function parse(input, now, opts) {
  var config = options(opts)
  var lang = languageFor(config.language)
  var nowDate = now instanceof Date ? now : new Date(now === undefined ? Date.now() : now)
  var split = splitDescription(input)
  input = split.line
  // Whole-line shortcuts, for the reschedule box: "2h", "30m", "1d". Only
  // alone, so "buy 2m cable" keeps its words.
  var shortcut = wholeLineShortcut(input, nowDate, lang, config)
  if (shortcut) return shortcut
  var tokens = tokenize(input, lang)
  var state = { tags: [], opts: config, lang: lang }
  var matched = []

  var i = 0
  while (i < tokens.length) {
    var prevUsed = i > 0 && tokens[i - 1].used
    var hit = tryMatch(tokens, i, state, prevUsed)
    var start = i
    // A preposition in front of a phrase goes with it: "on friday", "by 25 dec".
    var preposition = hit ? 0 : phraseLen(tokens, i, lang.prepositions)
    if (preposition && tokens[i + preposition]) {
      hit = tryMatch(tokens, i + preposition, state, true)
      if (hit) hit.len += preposition
    }
    if (hit) {
      var words = []
      for (var j = start; j < start + hit.len; j++) {
        tokens[j].used = true
        words.push(tokens[j].raw)
      }
      matched.push(words.join(" "))
      i = start + hit.len
    } else {
      i += 1
    }
  }

  var title = tokens.filter(function(token) { return !token.used }).map(function(token) { return token.raw }).join(" ").trim()
  // What no phrase claimed. Empty means the line was all date, tags and so on
  // (the edit form's Due box needs exactly that).
  var rest = title
  if (title === "") title = String(input || "").trim()

  var resolved = resolve(state, nowDate, config)
  return {
    title: title,
    dueAt: resolved.dueAt,
    hasTime: resolved.hasTime,
    recur: state.recur || null,
    tags: state.tags,
    priority: state.priority || 0,
    description: split.description,
    rest: rest,
    matched: matched
  }
}

function wholeLineShortcut(input, nowDate, lang, config) {
  var tokens = tokenize(input, lang)
  if (tokens.length !== 1 || tokens[0].protect) return null
  var offset = compactOffset(tokens[0].word)
  if (!offset) return null
  var resolved = resolve({ offset: offset, tags: [] }, nowDate, config)
  return { title: String(input).trim(), dueAt: resolved.dueAt, hasTime: resolved.hasTime, recur: null,
           tags: [], priority: 0, description: "", rest: "", matched: [String(input).trim()] }
}

function tryMatch(tokens, i, state, prevUsed) {
  for (var matcher = 0; matcher < MATCHERS.length; matcher++) {
    var match = MATCHERS[matcher](tokens, i, state, prevUsed)
    if (!match) continue
    // Never consume words that a quote protected or that an earlier phrase
    // already took.
    var ok = true
    for (var k = i; k < i + match.len; k++) if (!tokens[k] || tokens[k].protect || tokens[k].used) ok = false
    if (!ok) continue
    if (applyMatch(state, match)) return { len: match.len }
  }
  return null
}

function dayPartHour(part, config) {
  if (part === "morning") return config.morningHour
  if (part === "afternoon") return config.afternoonHour
  if (part === "evening") return config.eveningHour
  if (part === "night") return config.nightHour
  return config.defaultHour
}

function resolveDate(date, now, config) {
  var today = startOfDay(now)
  var first = config && config.weekStart === "sunday" ? 0 : 1
  if (date.kind === "rel") return addDays(today, date.days)
  if (date.kind === "weekday") {
    var diff = (date.weekday - today.getDay() + 7) % 7
    if (diff === 0) diff = 7
    if (date.next) {
      // The given day in next calendar week (weekStart says when weeks begin).
      var nextWeek = addDays(weekStartOf(today, first), 7)
      return addDays(nextWeek, (date.weekday - first + 7) % 7)
    }
    return addDays(today, diff)
  }
  if (date.kind === "weekend") {
    var toSaturday = (6 - today.getDay() + 7) % 7
    if (today.getDay() === 0) toSaturday = date.next ? 6 : 0 // Sunday is still this weekend
    else if (date.next) toSaturday += 7
    return addDays(today, toSaturday)
  }
  if (date.kind === "nextweek") return addDays(weekStartOf(today, first), 7)
  if (date.kind === "nextyear") return new Date(today.getFullYear() + 1, 0, 1)
  if (date.kind === "monthStart") {
    var thisMonth = today.getMonth()
    var thisYear = today.getFullYear()
    if (date.next) return new Date(date.month > thisMonth ? thisYear : thisYear + 1, date.month, 1)
    if (date.month === thisMonth) return today
    return new Date(date.month > thisMonth ? thisYear : thisYear + 1, date.month, 1)
  }
  if (date.kind === "end") {
    if (date.unit === "week") {
      // Friday, or the week's last day (Sunday, or Saturday when weeks start on Sunday).
      var endDay = config && config.endOfWeek === "last" ? (first + 6) % 7 : 5
      return addDays(today, (endDay - today.getDay() + 7) % 7)
    }
    if (date.unit === "month") return new Date(today.getFullYear(), today.getMonth() + 1, 0)
    return new Date(today.getFullYear(), 11, 31)
  }
  if (date.kind === "monthDay") {
    // This month's, or the first month after that has the day (the 31st).
    for (var ahead = 0; ahead < 13; ahead++) {
      var monthFirst = new Date(today.getFullYear(), today.getMonth() + ahead, 1)
      if (date.day > daysInMonth(monthFirst.getFullYear(), monthFirst.getMonth())) continue
      var candidate = new Date(monthFirst.getFullYear(), monthFirst.getMonth(), date.day)
      if (candidate >= today) return candidate
    }
  }
  if (date.kind === "nextmonth") return new Date(today.getFullYear(), today.getMonth() + 1, 1)
  if (date.kind === "abs") {
    var year = date.year !== null ? date.year : today.getFullYear()
    var resolved = new Date(year, date.month, Math.min(date.day, daysInMonth(year, date.month)))
    if (!date.yearGiven && resolved < today) resolved = new Date(year + 1, date.month, Math.min(date.day, daysInMonth(year + 1, date.month)))
    return resolved
  }
  return today
}

function resolve(state, now, config) {
  var explicitTime = !!(state.time || state.dayPart)
  var hour = state.time ? state.time.hour : (state.dayPart ? dayPartHour(state.dayPart, config) : config.defaultHour)
  var minute = state.time ? state.time.minute : 0

  if (state.offset && state.offset.later) return { dueAt: laterMoment(state.offset.later, now, config), hasTime: true }

  if (state.offset) {
    var offset = state.offset
    if (offset.unit === "minute") return { dueAt: now.getTime() + offset.count * MINUTE_MS, hasTime: true }
    if (offset.unit === "hour") return { dueAt: now.getTime() + offset.count * HOUR_MS, hasTime: true }
    var base = startOfDay(now)
    if (offset.unit === "day") base = addDays(base, offset.count)
    else if (offset.unit === "week") base = addDays(base, offset.count * 7)
    else if (offset.unit === "month") base = addMonths(base, offset.count)
    else if (offset.unit === "year") base = addMonths(base, offset.count * 12)
    return { dueAt: atTime(base, hour, minute).getTime(), hasTime: explicitTime }
  }

  if (state.recur && !state.date) {
    return { dueAt: firstOccurrence(state.recur, now, hour, minute).getTime(), hasTime: explicitTime }
  }

  if (state.date) {
    var day = resolveDate(state.date, now, config)
    var dueDate = atTime(day, hour, minute)
    // "today" without a time (or "eod"), after that hour has passed: the
    // next full hour, rather than a task overdue the moment it is saved.
    if ((!explicitTime || (state.today && !state.time)) && dueDate.getTime() <= now.getTime() && startOfDay(dueDate).getTime() === startOfDay(now).getTime())
      dueDate = nextFullHour(now)
    return { dueAt: dueDate.getTime(), hasTime: explicitTime }
  }

  if (explicitTime) {
    var dueDate = atTime(now, hour, minute)
    // "this afternoon" once it has begun: the next full hour, still today.
    if (dueDate.getTime() <= now.getTime()) dueDate = state.today && !state.time ? nextFullHour(now) : addDays(dueDate, 1)
    return { dueAt: dueDate.getTime(), hasTime: true }
  }

  return { dueAt: null, hasTime: false }
}

// "later": laterHours from now. "later today" stops at midnight. Plain
// "later" stays within the day, from the morning hour to the evening hour:
// before the morning it is the morning hour, and with under an hour of the
// day left it is tomorrow morning.
function laterMoment(kind, now, config) {
  var due = now.getTime() + Math.max(1, config.laterHours || 2) * HOUR_MS
  if (kind === "today") return Math.min(due, atTime(now, 23, 59).getTime())
  var dayStart = atTime(now, config.morningHour, 0).getTime()
  var dayEnd = atTime(now, config.eveningHour, 0).getTime()
  if (dayEnd <= dayStart) return due
  if (dayEnd - now.getTime() < HOUR_MS) return atTime(addDays(now, 1), config.morningHour, 0).getTime()
  return Math.min(Math.max(due, dayStart), dayEnd)
}

// The first moment a recurrence fires at or after now.
function firstOccurrence(recur, now, hour, minute) {
  var candidate = atTime(now, hour, minute)
  if (recur.unit === "week" && recur.weekday !== undefined) {
    var diff = (recur.weekday - candidate.getDay() + 7) % 7
    candidate = addDays(candidate, diff)
    if (candidate.getTime() <= now.getTime()) candidate = addDays(candidate, 7)
    return candidate
  }
  if (recur.unit === "weekday") {
    while (isWeekend(candidate) || candidate.getTime() <= now.getTime()) candidate = addDays(candidate, 1)
    return candidate
  }
  if (candidate.getTime() <= now.getTime()) candidate = addDays(candidate, 1)
  return candidate
}

// The next due moment after completing a recurring task that was due at
// prevDueAt: steps by the interval, keeping the local time of day, until it
// lands after now.
function nextOccurrence(recur, prevDueAt, now) {
  if (!recur) return null
  var nowMs = now instanceof Date ? now.getTime() : Number(now)
  var next = new Date(prevDueAt)
  var every = Math.max(1, recur.every || 1)
  var steps = 0
  do {
    if (recur.unit === "day") next = addDays(next, every)
    else if (recur.unit === "week") next = addDays(next, 7 * every)
    else if (recur.unit === "weekday") {
      next = addDays(next, 1)
      while (isWeekend(next)) next = addDays(next, 1)
    } else if (recur.unit === "month") next = addMonths(next, every)
    else if (recur.unit === "year") next = addMonths(next, 12 * every)
    else return null
    steps += 1
  } while (next.getTime() <= nowMs && steps < 100000)
  return next.getTime()
}

// A recurrence rule as a compact, stable string for storage and display
// lookups: "day:1", "week:2", "week:1:5" (Fridays), "weekday", "month:1".
function recurToString(recur) {
  if (!recur) return ""
  if (recur.unit === "weekday") return "weekday"
  var text = recur.unit + ":" + (recur.every || 1)
  if (recur.weekday !== undefined) text += ":" + recur.weekday
  return text
}

function recurFromString(text) {
  if (!text) return null
  var parts = String(text).split(":")
  if (parts[0] === "weekday") return { unit: "weekday", every: 1 }
  if (["day", "week", "month", "year"].indexOf(parts[0]) === -1) return null
  var recur = { unit: parts[0], every: Math.max(1, parseInt(parts[1], 10) || 1) }
  if (parts.length > 2 && parts[2] !== "") {
    var weekday = parseInt(parts[2], 10)
    if (weekday >= 0 && weekday <= 6) recur.weekday = weekday
  }
  return recur
}

function pad2(value) {
  return (value < 10 ? "0" : "") + value
}


function fill(template, values) {
  return String(template).replace(/\{(\w+)\}/g, function(all, key) { return values[key] !== undefined ? values[key] : all })
}

// The edit form's Task box: the title (quoted when it would itself read as
// a date or a tag) with its tags and priority. No date.
function titlePhrase(task, opts) {
  var title = String(task.title || "")
  var probe = parse(title, new Date(2000, 0, 1), opts)
  var parts = [probe.matched.length > 0 && title.indexOf("\"") === -1 ? "\"" + title + "\"" : title]
  var tags = task.tags || []
  for (var i = 0; i < tags.length; i++) parts.push("#" + tags[i])
  if (task.priority > 0) parts.push("!" + task.priority)
  return parts.join(" ")
}

function recurPhrase(recur, opts) {
  if (!recur) return ""
  var write = languageFor(options(opts).language).source.write
  if (recur.unit === "weekday") return write.everyWeekday
  if (recur.unit === "week" && recur.weekday !== undefined) return fill(write.everyNamedDay, { weekday: write.weekdays[recur.weekday] })
  if (recur.every > 1) return fill(write.everyCount, { count: recur.every, unit: write.unitPlural[recur.unit] })
  return write.every[recur.unit]
}

// The edit form's Due box: the date in words of the chosen language that
// read back to the same moment, "today 15:00", "tomorrow 09:00", "friday
// 09:00", "27 dec 09:00", "3 jan 2027 09:00", with the repeat after it
// ("every month"). Empty without a due date.
function duePhrase(task, now, opts) {
  if (task.dueAt === null || task.dueAt === undefined) return ""
  var write = languageFor(options(opts).language).source.write
  var reference = now instanceof Date ? now : new Date(now === undefined ? Date.now() : now)
  var due = new Date(task.dueAt)
  var days = Math.round((startOfDay(due) - startOfDay(reference)) / DAY_MS)
  var day
  if (days === 0) day = write.today
  else if (days === 1) day = write.tomorrow
  // Within the coming week the weekday reads better, and "friday" means the
  // next Friday, which is this one.
  else if (days > 1 && days < 7) day = write.weekdays[due.getDay()]
  else day = fill(write.dayMonth, { day: due.getDate(), month: write.months[due.getMonth()] })
    + (due.getFullYear() !== reference.getFullYear() || days < 0 ? " " + due.getFullYear() : "")
  var parts = [day, pad2(due.getHours()) + ":" + pad2(due.getMinutes())]
  var recur = typeof task.recur === "string" ? recurFromString(task.recur) : task.recur
  if (recur) parts.push(recurPhrase(recur, opts))
  return parts.join(" ")
}

// A whole task as one line (quick add syntax, English), for IPC and tests.
function phrase(task) {
  var parts = [titlePhrase(task)]
  var recur = typeof task.recur === "string" ? recurFromString(task.recur) : task.recur
  if (recur) parts.push(recurPhrase(recur))
  if (task.dueAt !== null && task.dueAt !== undefined) {
    var due = new Date(task.dueAt)
    parts.push(due.getFullYear() + "-" + pad2(due.getMonth() + 1) + "-" + pad2(due.getDate()) + " " + pad2(due.getHours()) + ":" + pad2(due.getMinutes()))
  }
  if (task.description) parts.push("-- " + task.description)
  return parts.join(" ")
}

// Node/Bun test hook; QML never sees `module`.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parse: parse, nextOccurrence: nextOccurrence, firstOccurrence: firstOccurrence,
    recurToString: recurToString, recurFromString: recurFromString,
    phrase: phrase, titlePhrase: titlePhrase, duePhrase: duePhrase,
    languages: languages, sample: sample, isNone: isNone,
    LANGUAGES: LANGUAGES, DEFAULTS: DEFAULTS
  }
}
