import { execFileSync } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"
import { overrides } from "../vite-mimes.mjs"

const path = "packages/vite/src/node/plugins/asset.ts"
const marker = "<!-- check-vite-mime -->"

// Treat upstream TypeScript as text. Stop on unknown statements instead of
// silently comparing only the assignments we happened to recognize.
export function compare(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")
  const fn = /export\s+function\s+registerCustomMime\s*\(\s*\)\s*(?::\s*void\s*)?\{([^{}]*)\}/
  const match = code.match(fn)
  if (!match) return ["Cannot find or parse `registerCustomMime()`."]
  const rest = code.replace(fn, "")
  const problems = []
  if (!/import\s+\*\s+as\s+mrmime\s+from\s+['"]mrmime['"]/.test(rest))
    problems.push("Vite's mrmime import changed.")
  if (!/^\s*registerCustomMime\s*\(\s*\)\s*;?\s*$/m.test(rest))
    problems.push("Cannot find the call to `registerCustomMime()`.")
  if (/\bmrmime\s*(?:\.\s*mimes\b|\[)/.test(rest))
    problems.push("Found other mrmime table access outside `registerCustomMime()`.")
  if (!/\bmrmime\.lookup\(\s*file\s*\)\s*\?\?\s*['"]application\/octet-stream['"]/.test(rest))
    problems.push("Vite's MIME lookup or fallback changed.")

  const remote = new Map()
  for (const statement of match[1].split(/[;\n]/)) {
    if (!statement.trim()) continue
    const entry = statement.trim().match(/^mrmime\.mimes\.([\w-]+)\s*=\s*(['"])([\w.+-]+\/[\w.+-]+)\2$/)
    if (!entry || remote.has(entry[1]))
      return [...problems, "Unexpected or duplicate assignment in `registerCustomMime()`."]
    remote.set(entry[1], entry[3])
  }
  for (const ext of new Set([...Object.keys(overrides), ...remote.keys()])) {
    const local = Object.hasOwn(overrides, ext) ? overrides[ext] : "absent"
    const vite = remote.get(ext) ?? "absent"
    if (local !== vite) problems.push(`\`.${ext}\`: local \`${local}\`, Vite \`${vite}\`.`)
  }
  return problems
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

function gh(...args) {
  return execFileSync("gh", args, { encoding: "utf8" }).trim()
}

export function report(problems, link, run = gh) {
  const api = `repos/${process.env.GITHUB_REPOSITORY}/issues`
  const issues = JSON.parse(run("api", "--paginate", "--slurp",
    `${api}?state=open&creator=github-actions%5Bbot%5D&per_page=100`))
  const issue = issues.flat().find(i => !i.pull_request && i.user.login === "github-actions[bot]" && i.body?.startsWith(marker))
  if (!problems.length) {
    if (issue) run("api", "-X", "PATCH", `${api}/${issue.number}`, "-f", "state=closed", "-f", "state_reason=completed")
    return
  }
  const details = [marker, "", ...problems.map(p => `- ${p}`), ""].join("\n")
  if (issue?.body.replaceAll("\r\n", "\n").startsWith(details + "\n")) return
  const body = `${details}\n[Vite source](${link}) · [Local overrides](https://github.com/${process.env.GITHUB_REPOSITORY}/blob/main/vite-mimes.mjs)`
  if (issue) run("api", "-X", "PATCH", `${api}/${issue.number}`, "-f", `body=${body}`)
  else run("api", "-X", "POST", api, "-f", "title=Review Vite MIME overrides", "-f", `body=${body}`, "-F", "assignees[]=bddjr")
}

if (import.meta.main) {
  const headers = { accept: "application/vnd.github.sha" }
  if (process.env.GH_TOKEN) headers.authorization = `Bearer ${process.env.GH_TOKEN}`
  let link = "https://github.com/vitejs/vite"
  let problems
  try {
    const sha = (await download("https://api.github.com/repos/vitejs/vite/commits/main", headers))?.trim()
    if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Could not resolve Vite main")
    link += `/blob/${sha}/${path}`
    const source = await download(`https://raw.githubusercontent.com/vitejs/vite/${sha}/${path}`)
    problems = source === null ? [`Vite source file not found: ${path}`] : compare(source)
  } catch (error) {
    console.error(error)
    problems = ["Could not check Vite's source. See the Check Vite MIME overrides workflow logs."]
  }
  console.log(link, problems.length ? problems.join("\n") : "MIME overrides match.")
  if (process.argv.includes("--report")) report(problems, link)
  if (problems.length) process.exitCode = 1
}
