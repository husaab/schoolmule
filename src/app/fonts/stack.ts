// One font-family list for a family served as several unicode-range faces
// (the generated modules beside this file, from scripts/sync-fonts.mjs).
//
// Each next/font/local face is its own family: fontFamily is "'face'" or, for
// the face that computes the fallback, "'face', 'face Fallback'". The list
// puts every face before the fallback, so a character outside the first
// face's range still reaches its own face before the fallback font.

interface LoadedFont {
  style: { fontFamily: string }
}

const families = (font: LoadedFont): string[] =>
  font.style.fontFamily
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

/** The first font's face, every other font's face, then the first font's fallback. */
export function stack(first: LoadedFont, ...rest: LoadedFont[]): string {
  const [face, ...fallback] = families(first)
  return [face, ...rest.flatMap(families), ...fallback].join(', ')
}
