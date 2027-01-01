import { mimes } from "mrmime"
import fs from "fs"
import { registerCustomMime } from "./vite-mimes.ts"

registerCustomMime()

fs.writeFileSync(new URL("../index.mjs", import.meta.url), `export const mimes = ${JSON.stringify(mimes, null, '\t')}
export function lookup(filename) {
\tfilename = ('' + filename).trim()
\treturn mimes[filename.slice(filename.lastIndexOf('.') + 1).toLowerCase()]
}`)
