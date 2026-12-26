// Ctrl+/ (⌘/ on a Mac): what the keyboard does in the library.
'use client'

import { CommandLineIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { ModalBody, ModalHeader } from '@/components/shared/modalKit'

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
export const ctrl = (key: string) => (isMac() ? `⌘${key}` : `Ctrl+${key}`)

const list = (): [string, [string, string][]][] => [
  ['Select', [
    ['Arrow keys', 'Go to the next file'], ['Shift + arrow keys', 'Select more'], [`${isMac() ? '⌃' : 'Ctrl'} + Space`, 'Add or remove this one'],
    [ctrl('A'), 'Select everything here'], ['Esc', 'Clear the selection'],
  ]],
  ['Files and folders', [
    ['Enter or Space', 'Open'], ['F2, or click a selected name', 'Rename'], ['Delete', 'Move to Trash'], [`${ctrl('X')}, then ${ctrl('V')}`, 'Cut, then move here'],
    [ctrl('V'), 'Add a copied picture'], [ctrl('Z'), 'Undo'], [isMac() ? '⌃ + click' : 'Shift + F10', 'Open the menu'],
  ]],
  ['The page', [['/', 'Search'], [ctrl('/'), 'Show this list']]],
]

export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel="Keyboard shortcuts" style="w-full max-w-lg">
      <ModalHeader title="Keyboard shortcuts" icon={CommandLineIcon} />
      <ModalBody>
        {list().map(([heading, rows]) => (
          <section key={heading}>
            <h3 className="mb-1 text-sm font-semibold text-slate-900">{heading}</h3>
            <dl className="divide-y divide-slate-100">
              {rows.map(([keys, does]) => (
                <div key={keys} className="flex items-center justify-between gap-4 py-2 text-sm">
                  <dt className="order-2 shrink-0"><kbd className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-sans text-xs text-slate-700">{keys}</kbd></dt>
                  <dd className="text-slate-600">{does}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </ModalBody>
    </Modal>
  )
}
