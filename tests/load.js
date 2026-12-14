// Loads a QML JavaScript library (".pragma library" + plain functions) into
// Node or Bun. The pragma line is not JavaScript, so it is blanked out (the
// line count stays the same, so stack traces still point at the right line),
// and each `.import "file.js" as Name` line becomes a variable holding that
// file, loaded the same way (relative to the importing file, as in QML).
// Then the file runs with a CommonJS `module` it fills in itself.
"use strict"
const fs = require("fs")
const path = require("path")

function loadFile(file, imports) {
  const src = fs.readFileSync(file, "utf8")
    .replace(/^\.pragma library\s*$/m, "")
    .replace(/^\.import\s+"([^"]+)"\s+as\s+(\w+)\s*$/gm, (line, relative, name) => {
      imports[name] = loadFile(path.join(path.dirname(file), relative), {})
      return ""
    })
  const mod = { exports: {} }
  const names = Object.keys(imports)
  new Function("module", "exports", ...names, src + "\n//# sourceURL=" + file)(mod, mod.exports, ...names.map(n => imports[n]))
  return Object.keys(mod.exports).length > 0 ? mod.exports : moduleGlobals(src, file, imports)
}

// A file without a module hook (a language file is plain data): its
// top-level `var`s, read back by name.
function moduleGlobals(src, file, imports) {
  const names = [...src.matchAll(/^var\s+(\w+)/gm)].map(m => m[1])
  const importNames = Object.keys(imports)
  const body = src + "\nreturn {" + names.map(n => n + ": " + n).join(", ") + "}\n//# sourceURL=" + file
  return new Function(...importNames, body)(...importNames.map(n => imports[n]))
}

module.exports = function load(name) {
  return loadFile(path.join(__dirname, "..", name), {})
}
