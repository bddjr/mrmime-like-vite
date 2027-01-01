import { mimes } from "mrmime"
import fs from "fs"
import { overrides } from "./vite-mimes.mjs"

Object.assign(mimes, overrides)

fs.writeFileSync("index.mjs", `export const mimes = ${JSON.stringify(mimes, null, '\t')}
export function lookup(filename) {
\tfilename = ('' + filename).trim()
\treturn mimes[filename.slice(filename.lastIndexOf('.') + 1).toLowerCase()]
}`)
