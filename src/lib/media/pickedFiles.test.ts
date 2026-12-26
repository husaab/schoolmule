import { describe, expect, it } from 'vitest'
import { foldersFor, readFolderInput } from './pickedFiles'

describe('a chosen folder', () => {
  it('keeps its folders and leaves out what the computer put there', () => {
    const file = (webkitRelativePath: string) => ({ name: webkitRelativePath.split('/').pop(), webkitRelativePath }) as unknown as File
    const groups = readFolderInput(['Trip/a.jpg', 'Trip/.DS_Store', 'Trip/Day 1/Bus/b.jpg', 'Trip/.git/config'].map(file))
    expect(groups.map((g) => [g.path.join('/'), g.files.map((f) => f.name)])).toEqual([['Trip', ['a.jpg']], ['Trip/Day 1/Bus', ['b.jpg']]])
    expect(foldersFor(groups)).toEqual([['Trip'], ['Trip', 'Day 1'], ['Trip', 'Day 1', 'Bus']])
  })
})
