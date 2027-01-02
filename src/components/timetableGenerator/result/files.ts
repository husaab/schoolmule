// Browser-only helpers for the timetable's files and links (kept out of src/lib: the app has no DOM).

/** Saves a file the backend made, under a name that says what it is. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** "Option 1: Fewest gaps" + "class" + "pdf" -> "option-1-fewest-gaps-by-class.pdf". */
export function fileName(title: string, by: string, ext: 'pdf' | 'xlsx') {
  const base = `${title || 'timetable'} by ${by}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${base || 'timetable'}.${ext}`
}

/** Copies text; false when the browser won't (no permission, or an old browser). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Prints only the timetable grid: everything outside [data-tt-print] is hidden on paper. */
export const PRINT_CSS = `
@media print {
  @page { size: landscape; margin: 12mm; }
  body:has([data-tt-print]) *:not(:has([data-tt-print])):not([data-tt-print]):not([data-tt-print] *) { display: none !important; }
  body:has([data-tt-print]) *:has([data-tt-print]) {
    margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important;
    background: none !important; max-width: none !important; min-height: 0 !important; overflow: visible !important;
    position: static !important; gap: 0 !important;
  }
  [data-tt-print] { width: 100% !important; }
  [data-tt-print] * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`
