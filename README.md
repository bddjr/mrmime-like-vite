# mrmime-like-vite

Look up MIME types by filename or extension using [mrmime](https://github.com/lukeed/mrmime) with [Vite's MIME overrides](https://github.com/vitejs/vite/blob/main/packages/vite/src/node/plugins/asset.ts).

The package ships as an ES module with TypeScript declarations and no runtime dependencies.

## Install

```sh
npm install mrmime-like-vite
```

## Usage

```js
import { lookup, mimes } from "mrmime-like-vite"

lookup("/assets/favicon.ICO") // "image/x-icon"
lookup(".flac")               // "audio/flac"
lookup("png")                 // "image/png"
lookup("file.unknown")        // undefined

mimes.eot                     // "application/vnd.ms-fontobject"
```

`lookup(filename)` trims whitespace and looks up the text after the last dot, ignoring case. For a URL, pass its pathname so the query string and fragment stay out of the extension:

```js
const url = new URL("https://example.com/icon.ico?v=2")
const contentType = lookup(url.pathname) ?? "application/octet-stream"
```

`mimes` is the table used by `lookup`. Its keys are lowercase extensions without a leading dot.

## Vite overrides

| Extension | MIME type |
| --- | --- |
| `.ico`, `.cur` | `image/x-icon` |
| `.flac` | `audio/flac` |
| `.eot` | `application/vnd.ms-fontobject` |

## Build

Run `pnpm install --frozen-lockfile` and `pnpm build` to regenerate `index.mjs` from the locked version of mrmime and the overrides in [vite-mimes.mjs](vite-mimes.mjs).

Run `node scripts/check-vite.mjs` to compare those overrides with Vite's `main` branch. GitHub Actions runs this check daily and opens an issue if the mappings differ or the registration code no longer matches the expected structure.

## License

[MIT](LICENSE)
