import { parse } from "@babel/parser"
import assert from "node:assert/strict"
import fs from "node:fs"
import { setTimeout as delay } from "node:timers/promises"
import { mimes } from "mrmime"

const path = "packages/vite/src/node/plugins/asset.ts"
const target = new URL("./vite-mimes.ts", import.meta.url)
const readme = new URL("../README.md", import.meta.url)

function member(node, name) {
  return node?.type === "MemberExpression" && !node.computed && node.property.name === name
}

function isTable(node) {
  return member(node, "mimes") && node.object.type === "Identifier" && node.object.name === "mrmime"
}

// Only copy statements whose effects can be computed without running Vite.
export function extract(source) {
  const { program } = parse(source, { sourceType: "module", plugins: ["typescript"] })
  const exported = program.body.find(n => n.type === "ExportNamedDeclaration" &&
    n.declaration?.id?.name === "registerCustomMime")
  const fn = exported?.declaration
  assert(fn?.type === "FunctionDeclaration" && !fn.async && !fn.generator && !fn.params.length &&
    !fn.typeParameters && (!fn.returnType || fn.returnType.typeAnnotation.type === "TSVoidKeyword"),
    "Cannot find a standalone registerCustomMime() function.")
  assert(program.body.some(n => n.type === "ImportDeclaration" && n.source.value === "mrmime" &&
    n.importKind !== "type" && n.specifiers.some(s => s.type === "ImportNamespaceSpecifier" && s.local.name === "mrmime")),
    "Vite's mrmime import changed.")

  const rest = source.slice(0, exported.start) + source.slice(exported.end)
  const code = rest.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")
  assert(/^\s*registerCustomMime\s*\(\s*\)\s*;?\s*$/m.test(code), "Vite no longer calls registerCustomMime().")
  assert(!/\bmrmime\s*(?:\.\s*mimes\b|\[)/.test(code), "Vite accesses mrmime.mimes outside registerCustomMime().")
  assert(/\bmrmime\.lookup\(\s*file\s*\)\s*\?\?\s*['"]application\/octet-stream['"]/.test(code),
    "Vite's MIME lookup or fallback changed.")

  const entries = new Map()
  function add(key, value) {
    assert(typeof key === "string" && /^[a-z0-9][a-z0-9_-]*$/.test(key) && !Object.hasOwn(Object.prototype, key),
      "Unsupported extension or dynamic key.")
    assert(value?.type === "StringLiteral" && /^[\w.+-]+\/[\w.+-]+$/.test(value.value),
      "Expected a literal MIME type.")
    entries.set(key, value.value)
  }
  for (const statement of fn.body.body) {
    const e = statement.expression
    if (e?.type === "AssignmentExpression" && e.operator === "=" &&
        e.left.type === "MemberExpression" && isTable(e.left.object)) {
      const { computed, property } = e.left
      add(computed ? property.value : property.name, e.right)
    } else if (e?.type === "CallExpression" && member(e.callee, "assign") &&
        e.callee.object.name === "Object" && e.arguments.length === 2 &&
        isTable(e.arguments[0]) && e.arguments[1].type === "ObjectExpression") {
      for (const prop of e.arguments[1].properties) {
        assert(prop.type === "ObjectProperty" && !prop.computed, "Expected literal properties in Object.assign().")
        add(prop.key.name ?? prop.key.value, prop.value)
      }
    } else {
      throw new Error("The function contains logic other than literal MIME assignments.")
    }
  }
  const text = source.slice(exported.start, exported.end)
  return { entries, module: `import * as mrmime from 'mrmime'\n\n// https://github.com/vitejs/vite/blob/main/${path}\n${text}\n` }
}

async function sync({ entries, module }) {
  const expected = { ...mimes, ...Object.fromEntries(entries) }
  fs.writeFileSync(target, module)
  await import("./build.mjs")
  const built = await import("../index.mjs")
  assert.deepEqual(built.mimes, expected)
  for (const [ext, type] of Object.entries(expected)) {
    assert.equal(built.lookup(`file.${ext}`), type)
  }

  const rows = Map.groupBy([...entries.keys()], key => entries.get(key))
  const table = [...rows].map(([type, keys]) =>
    `| ${keys.map(k => "`." + k + "`").join(", ")} | \`${type}\` |`).join("\n")
  const doc = fs.readFileSync(readme, "utf8").replaceAll("\r\n", "\n")
  const section = /(\| Extension \| MIME type \|\n\| --- \| --- \|\n)(?:\|[^\n]*\n)*/
  assert(section.test(doc), "Could not locate the MIME table in README.md.")
  fs.writeFileSync(readme, doc.replace(section, (_, header) => header + table + "\n"))
}

async function download(url, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
      if (response.status === 404) return null
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.text()
    } catch (error) {
      if (attempt === 3) throw error
      await delay(2000 * attempt)
    }
  }
}

function output(key, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
}

if (import.meta.main) {
  let reason = "Cannot download the Vite asset plugin."
  try {
    const sha = (await download("https://api.github.com/repos/vitejs/vite/commits/main",
      { accept: "application/vnd.github.sha" }))?.trim()
    assert(/^[a-f0-9]{40}$/.test(sha), "Could not resolve Vite main")
    const link = `https://github.com/vitejs/vite/blob/${sha}/${path}`
    console.log(link)
    output("source", link)
    const source = await download(`https://raw.githubusercontent.com/vitejs/vite/${sha}/${path}`)
    assert(source, "Vite source file not found")
    reason = "Cannot copy registerCustomMime() as a standalone function."
    const candidate = extract(source)
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8").replaceAll("\r\n", "\n") === candidate.module) {
      console.log("registerCustomMime() matches Vite.")
    } else if (process.argv.includes("--sync")) {
      reason = "The copied function failed build or lookup validation."
      await sync(candidate)
      console.log("Copied registerCustomMime() and verified the generated package.")
    } else {
      console.log("registerCustomMime() changed. Run with --sync to apply and verify it.")
      process.exitCode = 1
    }
  } catch (error) {
    console.error(error)
    output("problem", reason)
    process.exitCode = 1
  }
}
