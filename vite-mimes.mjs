// registerCustomMime in https://github.com/vitejs/vite/blob/main/packages/vite/src/node/plugins/asset.ts
export const overrides = {
  // https://github.com/lukeed/mrmime/issues/3
  // Prefer image/x-icon over image/vnd.microsoft.icon for compatibility.
  ico: "image/x-icon",
  // https://mimesniff.spec.whatwg.org/#matching-an-image-type-pattern
  cur: "image/x-icon",
  // https://developer.mozilla.org/en-US/docs/Web/Media/Formats/Containers#flac
  flac: "audio/flac",
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Basics_of_HTTP/MIME_types/Common_types
  eot: "application/vnd.ms-fontobject",
}
