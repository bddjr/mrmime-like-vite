import { execFileSync } from "node:child_process"

const marker = "<!-- check-vite-mime -->"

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
  const body = `${details}\n[Vite source](${link}) · [Local overrides](https://github.com/${process.env.GITHUB_REPOSITORY}/blob/main/scripts/vite-mimes.ts) · [Check logs](https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID})`
  if (issue) run("api", "-X", "PATCH", `${api}/${issue.number}`, "-f", `body=${body}`)
  else run("api", "-X", "POST", api, "-f", "title=Review Vite MIME overrides", "-f", `body=${body}`, "-F", "assignees[]=bddjr")
}

if (import.meta.main) {
  const { PROBLEM, SOURCE, JOB_STATUS } = process.env
  const problems = JOB_STATUS === "success" ? [] : [PROBLEM || "The Vite sync workflow failed. See the check logs."]
  report(problems, SOURCE || "https://github.com/vitejs/vite")
}
