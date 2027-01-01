import assert from "node:assert/strict"
import { test } from "node:test"
import { extract } from "./check-vite.mjs"

function plugin(body) {
  return `import * as mrmime from 'mrmime'
export function registerCustomMime(): void {
  ${body}
}
registerCustomMime()
const mimeType = mrmime.lookup(file) ?? 'application/octet-stream'`
}

test("preserves comments and the entire function, without copying surrounding code", () => {
  const source = plugin(`// The closing brace } is part of a comment.
  mrmime.mimes['ico'] = 'image/x-icon'
  Object.assign(mrmime.mimes, { flac: 'audio/flac' })`)
  const result = extract(source)
  assert.deepEqual([...result.entries], [["ico", "image/x-icon"], ["flac", "audio/flac"]])
  assert.equal(result.module.slice(result.module.indexOf("export ")),
    source.slice(source.indexOf("export "), source.indexOf("\nregisterCustomMime()")) + "\n")
})

test("rejects dependencies and side effects even alongside valid overrides", () => {
  for (const statement of [
    "mrmime.mimes.ico = getMime()",
    "mrmime.mimes[ext] = 'image/x-icon'",
    "mrmime.mimes.__proto__ = 'image/x-icon'",
    "Object.assign(mrmime.mimes, { ...defaults })",
    "Object.assign(mrmime.mimes, { get ico() { return 'image/x-icon' } })",
    "runSomething()",
  ]) {
    assert.throws(() => extract(plugin("mrmime.mimes.cur = 'image/x-icon'; " + statement)), statement)
  }
})

test("requires the expected Vite registration and lookup", () => {
  const source = plugin("mrmime.mimes.ico = 'image/x-icon'")
  assert.throws(() => extract(source.replace("\nregisterCustomMime()", "\n// registerCustomMime()")))
  assert.throws(() => extract(source.replace("mrmime.lookup", "other.lookup")))
  assert.throws(() => extract(source + "\nmrmime.mimes.cur = 'image/x-icon'"))
})
