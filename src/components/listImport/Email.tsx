/** An email that may go on to a new line before the @, rather than in the middle of a word. */
export default function Email({ children }: { children: string }) {
  const at = children.lastIndexOf('@')
  return at < 0 ? children : <>{children.slice(0, at)}<wbr />{children.slice(at)}</>
}
