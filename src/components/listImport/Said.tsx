// A sentence that quotes the files: “…” keeps its own direction, so an Arabic
// name or value doesn't turn the words around it.

import { Fragment } from 'react'

export default function Said({ children }: { children: string }) {
  return children.split(/“([^”]*)”/).map((part, i) => (i % 2 ? <Fragment key={i}>“<bdi>{part}</bdi>”</Fragment> : part))
}
