import { PUBLISHED_PRICES, RATE_URL, SCHOOL_SIZES, USD_TO_CAD, costText, yearlyCosts } from '@/lib/marketing/softwarePrices'
import { A, Bullets, DataTable, Heading, Numbers, P, StartBox } from '../article/prose'
import { Accent } from '../ui'
import { TO } from './links'
import type { Guide } from './types'

const SHOWN = yearlyCosts(
  'schoolinsight', 'dreamclass', 'schoolmule', 'quickschools', 'montessori-compass', 'transparent-classroom', 'gradelink', 'schoolcues', 'sycamore',
)

function Body() {
  return (
    <>
      <P>
        For a school of 100 students, published prices run from under $1,000 to about $7,000 a year in Canadian dollars. Many companies don’t publish a price at all. You fill in a form, and someone calls.
      </P>
      <P>We sell one of the products on this page, so check us: every price links to the company’s own page.</P>

      <Heading id="how-they-charge">The four ways companies charge</Heading>
      <Bullets>
        <li><strong>By school size.</strong> One price for the whole school, in steps. It’s easy to plan for. Ask what happens when you grow past a step in the middle of the year.</li>
        <li><strong>By student.</strong> You pay for each child. It’s fair to a tiny school, and it goes up with every family that joins. Ask whether you pay in July.</li>
        <li><strong>By teacher.</strong> You pay for each staff account. Look at part-time and specialist teachers, who cost the same as everyone else.</li>
        <li><strong>By quote.</strong> You tell them about your school and they name a price. Ask for it in writing, with year two included.</li>
      </Bullets>

      <Heading id="prices">Prices you can check yourself</Heading>
      <DataTable
        wide
        caption="Published prices of school software, by company"
        head={['Product', 'How it charges', 'Published price']}
        rows={PUBLISHED_PRICES.map((p) => [<A key={p.key} href={p.href}>{p.name}</A>, p.how, p.published])}
      />
      <P>
        <A href="https://www.edsby.com/faqs/">Edsby</A>, <A href="https://www.trymyschool.com/aboutus">MySchool</A> and <A href="https://mybrightwheel.com/pricing/">Brightwheel</A> ask you to contact them for a private school price.
      </P>
      <P>
        These products don’t all do the same job. The two Montessori ones are built around lesson records. Brightwheel is built for child care. Compare them on what you need first, and on price second.
      </P>

      <Heading id="three-schools">What that means for three schools</Heading>
      <P>
        This is one year at the published price, in Canadian dollars, before tax and set-up fees. US prices are changed at <A href={RATE_URL}>the Bank of Canada’s rate for December 31, 2026</A>, {USD_TO_CAD}. “Ask” means the company gives you a quote.
      </P>
      <DataTable
        caption="One year’s published price for schools of 40, 100 and 200 students, in Canadian dollars"
        head={['', ...SCHOOL_SIZES.map((n) => `${n} students`)]}
        rows={SHOWN.map((c) => [c.name, ...SCHOOL_SIZES.map((n) => costText(c, n))])}
      />
      <P>
        Ours isn’t the lowest. SchoolInsight’s published price is well below it at every size, and DreamClass is a little less at 100 students. Price tells you who to look at. It doesn’t tell you whether the report card comes out the way your parents expect.
      </P>

      <Heading id="extras">The costs that aren’t on the price page</Heading>
      <P>Ask about each of these before you sign:</P>
      <Numbers>
        <li><strong>Setting up.</strong> Is there a fee? Who brings in your students and families?</li>
        <li><strong>Training.</strong> DreamClass includes it with a yearly plan and <A href="https://www.dreamclass.io/pricing/">charges US$500 for four sessions</A> on a monthly one. That’s clear and fair. Ask everyone else for the same answer.</li>
        <li><strong>Report cards.</strong> Are they included? Will they make <em>your</em> report card, or only theirs?</li>
        <li><strong>Extra modules.</strong> Registration forms, text messages and online payments are often separate.</li>
        <li><strong>Leaving.</strong> Can you take out your students, marks and report cards, in files you can open? How long do they keep them?</li>
        <li><strong>Next year.</strong> Will the price go up when you renew?</li>
      </Numbers>
      <P>Then there’s your own time, which is the biggest cost. Plan on a few evenings for class lists, and a term before every teacher is comfortable.</P>

      <Heading id="when-not-to-buy">When you shouldn’t buy anything</Heading>
      <P>If you have fifteen students and two teachers, a good spreadsheet and a shared calendar may be enough. Buy software when one of these is true:</P>
      <Bullets>
        <li>Report cards take more than a weekend.</li>
        <li>Two people keep two versions of the same list.</li>
        <li>Parents ask the same question by text, email and at the door.</li>
        <li>Only one person knows where everything is, and they’re going on leave.</li>
      </Bullets>

      <Heading id="choose">How to choose in a week</Heading>
      <P>
        Pick two products that publish a price or a free trial. Put the same real class in both. Take attendance for three days, enter one quiz, and make one report card. Ask your least technical teacher to do it while you watch.
      </P>
      <P>The one they finish without asking you for help is the one to buy.</P>
      <StartBox from="guide-cost" title="Make SchoolMule one of the two.">
        Set up your school yourself and try it with a real class. It’s free for 30 days, with no card.
      </StartBox>
    </>
  )
}

export const softwareCost: Guide = {
  slug: 'school-management-software-cost',
  path: '/guides/school-management-software-cost',
  name: 'What software costs',
  metaTitle: 'School Management Software Cost for Small Schools (2027)',
  description: 'What school software costs a school of 40, 100 or 200 students, from prices that vendors publish themselves. With the extras to ask about before you sign.',
  title: <>What school software costs <Accent className="text-brand-ink">a small school</Accent></>,
  headline: 'What school management software costs a small school in 2027',
  lead: 'Published prices from nine companies, and the sums for schools of 40, 100 and 200 students.',
  checked: 'Every price was read on the company’s own page on',
  card: TO.cost.text,
  og: { title: 'What school software costs', accent: 'a small school.', sub: 'Published prices, worked out for 40, 100 and 200 students.' },
  contents: [
    { id: 'how-they-charge', label: 'How companies charge' },
    { id: 'prices', label: 'Published prices' },
    { id: 'three-schools', label: 'What three schools pay' },
    { id: 'extras', label: 'Costs that aren’t listed' },
    { id: 'when-not-to-buy', label: 'When not to buy' },
    { id: 'choose', label: 'Choose in a week' },
  ],
  related: [TO.compare, TO.pricing, TO.reportCards],
  Body,
}
