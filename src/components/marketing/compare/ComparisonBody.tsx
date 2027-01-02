import { Bullets, DataTable, Heading, Note, StartBox } from '../article/prose'
import type { Comparison } from './types'

/** The same sections, in the same order, for every product: theirs first. */
export const comparisonContents = ({ product }: Comparison) => [
  { id: 'in-short', label: 'In short' },
  { id: 'who-for', label: 'Who each one is for' },
  { id: 'price', label: 'Price' },
  { id: 'what-each-does', label: 'What each one does' },
  { id: 'choose-them', label: `Choose ${product} if` },
  { id: 'choose-us', label: 'Choose SchoolMule if' },
  { id: 'moving', label: 'Moving your lists' },
]

export default function ComparisonBody({ data }: { data: Comparison }) {
  const { slug, product, inShort, whoFor, price, rows, chooseThem, chooseUs, moving } = data
  return (
    <>
      <Note title="We make SchoolMule.">
        So read this with that in mind. Everything here about {product} comes from its own public pages, and the links go to them. If something has changed, or we got it wrong, write to us and we’ll fix it.
      </Note>

      <Heading id="in-short">In short</Heading>
      {inShort}

      <Heading id="who-for">Who each one is for</Heading>
      <DataTable
        caption={`Who ${product} and SchoolMule are for`}
        head={['', 'Made for']}
        rows={[[product, whoFor.them], ['SchoolMule', whoFor.us]]}
      />

      <Heading id="price">Price</Heading>
      {price}

      <Heading id="what-each-does">What each one does</Heading>
      <DataTable
        wide
        caption={`What ${product} and SchoolMule do`}
        head={['', product, 'SchoolMule']}
        rows={rows.map((r) => [r.what, r.them, r.us])}
      />

      <Heading id="choose-them">Choose {product} if</Heading>
      <Bullets>{chooseThem.map((c, i) => <li key={i}>{c}</li>)}</Bullets>

      <Heading id="choose-us">Choose SchoolMule if</Heading>
      <Bullets>{chooseUs.map((c, i) => <li key={i}>{c}</li>)}</Bullets>

      <Heading id="moving">Moving your lists across</Heading>
      {moving}

      <StartBox from={`compare-${slug}`} title="See it with your own class.">
        Set up your school, add one class and print a report card. It’s free for 30 days, with no card, and nobody will call you unless you ask.
      </StartBox>
    </>
  )
}
