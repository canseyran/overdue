"use strict"
// Every language in Parser.LANGUAGES is checked the same way, so a new
// language file is tested as soon as it is listed there:
//   - its own `examples` parse to the dates it says,
//   - every date the edit form writes back parses to the same moment,
//   - it has every entry English has, and the settings offer it.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("fs")
const path = require("path")
const P = require("./load")("Parser.js")
const M = require("./load")("Model.js")

// Wednesday 25 November 2026, 10:00 local time (as in languages/*.js).
const NOW = new Date(2026, 10, 25, 10, 0)
const pad = value => String(value).padStart(2, "0")
const stamp = ms => {
  const d = new Date(ms)
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes())
}
const codes = Object.keys(P.LANGUAGES)
const english = P.LANGUAGES.en

test("English is the default and every language is offered in settings", () => {
  assert.equal(P.DEFAULTS.language, "en")
  assert.equal(M.SETTINGS.language.value, "en")
  assert.deepEqual(M.SETTINGS.language.options, codes)
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "i18n", "en.json"), "utf8"))
  for (const code of codes) assert.equal(catalog["option." + code], P.LANGUAGES[code].name, "option." + code)
})

for (const code of codes) {
  const language = P.LANGUAGES[code]
  const opts = { language: code }

  test(code + ": has every entry English has", () => {
    assert.equal(language.code, code)
    for (const key of Object.keys(english)) assert.ok(key in language, code + " lacks " + key)
    for (const key of Object.keys(english.write)) assert.ok(key in language.write, code + " lacks write." + key)
    for (const key of Object.keys(english.samples)) assert.ok(language.samples[key], code + " lacks samples." + key)
    assert.equal(language.write.weekdays.length, 7)
    assert.equal(language.write.months.length, 12)
    assert.ok(language.examples.length >= 10, code + " needs examples")
  })

  test(code + ": examples parse to their dates", () => {
    for (const [phrase, due, recur] of language.examples) {
      const parsed = P.parse("x " + phrase, NOW, opts)
      assert.equal(parsed.title, "x", code + ": '" + phrase + "' left words in the title")
      assert.equal(stamp(parsed.dueAt), due, code + ": '" + phrase + "'")
      assert.equal(P.recurToString(parsed.recur), recur || "", code + ": '" + phrase + "' repeat")
    }
  })

  test(code + ": the edit form's Due box reads back to the same moment", () => {
    const moments = [
      [2026, 10, 25, 15, 0], [2026, 10, 26, 9, 0], [2026, 10, 28, 18, 30],
      [2026, 11, 24, 7, 5], [2027, 0, 3, 9, 0], [2026, 10, 1, 9, 0]
    ]
    const repeats = ["", "day:1", "week:1", "week:2", "week:1:1", "weekday", "month:1", "month:3", "year:1"]
    for (const [y, mo, d, h, mi] of moments) {
      for (const recur of repeats) {
        const task = { dueAt: new Date(y, mo, d, h, mi).getTime(), recur: recur }
        const line = P.duePhrase(task, NOW, opts)
        const back = P.parse(line, NOW, opts)
        assert.equal(back.rest, "", code + ": '" + line + "' left words")
        assert.equal(stamp(back.dueAt), stamp(task.dueAt), code + ": '" + line + "'")
        assert.equal(P.recurToString(back.recur), recur, code + ": '" + line + "' repeat")
      }
    }
  })

  test(code + ": a title that reads as a date is quoted in the Task box", () => {
    const weekday = language.write.weekdays[5]
    const line = P.titlePhrase({ title: weekday + " party", tags: [], priority: 0 }, opts)
    assert.equal(P.parse(line, NOW, opts).dueAt, null, code + ": '" + line + "'")
  })

  test(code + ": 'none' and the language's own word remove a date", () => {
    assert.equal(P.isNone("none", opts), true)
    for (const words of language.none) assert.equal(P.isNone(words, opts), true, code + ": '" + words + "'")
    assert.equal(P.isNone(language.samples.reschedule, opts), false)
  })

  test(code + ": the samples are understood", () => {
    for (const key of ["quickAdd", "add", "due", "reschedule"])
      assert.notEqual(P.parse(language.samples[key], NOW, opts).dueAt, null, code + ": samples." + key)
  })
}

test("German: words that are only words stay in the title", () => {
  const de = { language: "de" }
  assert.equal(P.parse("Morgenroutine planen", NOW, de).dueAt, null)
  assert.equal(P.parse("so ein Tag", NOW, de).dueAt, null)
  assert.equal(P.parse("Wochenende planen", NOW, de).dueAt, null)
  assert.equal(P.parse("Ohne Zucker kaufen", NOW, de).title, "Ohne Zucker kaufen")
  // English words mean nothing in German, and the other way round.
  assert.equal(P.parse("x tomorrow", NOW, de).dueAt, null)
  assert.equal(P.parse("x morgen", NOW).dueAt, null)
})

test("variants and slips do not turn ordinary words into dates", () => {
  for (const line of ["afternoon tea with sam", "morning run", "remember to call", "evening class notes"])
    assert.equal(P.parse(line, NOW).dueAt, null, line)
  const de = { language: "de" }
  for (const line of ["Mittagessen planen", "Nachmittagskaffee kaufen", "Abendessen kochen"])
    assert.equal(P.parse(line, NOW, de).dueAt, null, line)
  // The words a variant joined stay as written when they end up in the title.
  assert.equal(P.parse("after noon tea", NOW).title, "after noon tea")
})
