import { mimes } from "mrmime"
import fs from "fs"

// https://github.com/vitejs/vite/blob/main/packages/vite/src/node/plugins/asset.ts
// https://github.com/lukeed/mrmime/issues/3
// instead of `image/vnd.microsoft.icon` which is registered on IANA Media Types DB
// image/x-icon should be used instead for better compatibility (https://github.com/h5bp/html5-boilerplate/issues/219)
mimes.ico = 'image/x-icon'
// https://mimesniff.spec.whatwg.org/#matching-an-image-type-pattern
mimes.cur = 'image/x-icon'
// https://developer.mozilla.org/en-US/docs/Web/Media/Formats/Containers#flac
mimes.flac = 'audio/flac'
// https://developer.mozilla.org/en-US/docs/Web/HTTP/Basics_of_HTTP/MIME_types/Common_types
mimes.eot = 'application/vnd.ms-fontobject'

fs.writeFileSync("index.mjs", `export const mimes = ${JSON.stringify(mimes, null, '\t')}
export function lookup(filename) {
\tfilename = ('' + filename).trim()
\treturn mimes[filename.slice(filename.lastIndexOf('.') + 1).toLowerCase()]
}`)
