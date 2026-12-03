// The public front page: the first sheet of a chess bulletin, not a hero banner.
//
// Rendered for signed-out visitors only, so it never touches the app store:
// no app context, no API calls. A masthead under a rule, a diagram with its
// caption, two ruled lists (what it does, how it works), a closing band and a
// plain footer. Every claim on the page is true of the app as it stands.
//
// The free-forever promise sits directly under the opening paragraph, before
// the first call to action, and is set as a sentence in the reading face rather
// than as a badge: it is a condition of using the thing, not a decoration on it.
//
// Search engines get the same page a reader does. The markup below is semantic
// rather than decorative — one <h1>, a strict h2/h3 outline, <nav> around the
// two runs of links, one-sentence link text (with visually hidden continuations
// where the visible label is a single word like "Terms"), and a heading on every
// <section> so the document has an outline even with the CSS off. Nothing here
// changes a class or a layout value; the page looks exactly as it did.
import type { JSX } from 'react'
import { Link } from 'react-router-dom'
import { Board } from '../components/Board'
import { PAGE_SEO, Seo } from '../components/Seo'

// The Italian Game after 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move.
const ITALIAN_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'

const FEATURES: { term: string; body: string }[] = [
  {
    term: 'Positions, not games',
    body: "Every move of an opening is its own card. You see the board, the opponent's move is played for you, and you have to find yours from memory. Miss it and it comes back tomorrow; know it and it drifts away for a week.",
  },
  {
    term: 'Your games, not a syllabus',
    body: 'Connect chess.com or lichess, or paste a PGN. The app reads the openings you actually reach, so the lines you drill are the lines you keep getting. No engine review, no blunder count.',
  },
  {
    term: 'A reason for every move',
    body: 'Each card carries the idea behind the move, what it costs, and how it usually goes wrong. The explanation is on the same screen as the position, not in another tab.',
  },
]

const STEPS: { title: string; body: string }[] = [
  {
    title: 'Drill a position',
    body: 'Open a line and answer one move at a time. The scheduler decides what comes back and when, so you never revise the moves you already know.',
  },
  {
    title: 'Play your games',
    body: 'Your imported games are sorted by the opening they reach. You get a plain count of what you face and how often you reach it.',
  },
  {
    title: 'Find the gap',
    body: 'The app shows the point where your games leave your drilled lines. That is the next thing to learn, and it is usually not the thing you expected.',
  },
]

// The id lands on the <h2> so the surrounding <section> can point at it with
// aria-labelledby; nothing about the header changes.
const SectionHead = ({ id, title, line }: { id?: string; title: string; line: string }) => (
  <header className="mb-6 md:mb-8">
    <h2 id={id} className="font-serif text-[28px] leading-[1.15] font-[550] text-ink">
      {title}
    </h2>
    <p className="mt-2 font-serif text-[16px] leading-[1.5] text-ink-3 italic">{line}</p>
  </header>
)

const Ctas = () => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
    <Link to="/register" className="btn-primary !min-h-11 w-full px-5 sm:w-auto">
      Create account
    </Link>
    <Link to="/login" className="btn-ghost !min-h-11 w-full sm:w-auto">
      Sign in
    </Link>
  </div>
)

export default function Landing(): JSX.Element {
  const year = new Date().getFullYear()

  return (
    <div className="flex min-h-full flex-col break-words">
      {/* Title, description, canonical, social card and the SoftwareApplication
          graph for this route. Renders nothing. */}
      <Seo {...PAGE_SEO.home} />

      {/* 1. Masthead */}
      <header className="border-b border-rule-2">
        <div className="sheet flex items-center justify-between gap-3 py-3 sm:gap-6 md:py-4">
          <div className="min-w-0">
            {/* The site name, not a heading: the <h1> is the promise below. A second
                heading here would make the outline start with furniture. */}
            <p className="font-serif text-[19px] leading-tight font-semibold whitespace-nowrap text-ink">
              Opening&thinsp;Lab
            </p>
            <p className="hidden font-serif text-[13.5px] leading-snug text-ink-3 italic md:block">
              openings, drilled and explained
            </p>
          </div>
          <nav aria-label="Account" className="flex shrink-0 items-center gap-3 whitespace-nowrap sm:gap-5">
            <Link
              to="/login"
              title="Sign in to Opening Lab"
              className="inline-flex min-h-9 items-center font-sans text-[13px] text-ink-3 transition-colors hover:text-ink"
            >
              Sign in
              <span className="sr-only"> to Opening Lab</span>
            </Link>
            <Link
              to="/register"
              title="Create a free Opening Lab account"
              className="btn-primary !min-h-9 !py-1.5 max-[359px]:!px-2.5 max-[359px]:!text-[12.5px]"
            >
              Create account
              <span className="sr-only"> — free, no trial and no paid tier</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* 2. Hero */}
        {/* No aria-labelledby here: the <h1> is the page's heading, and naming the
            section after it would make a screen reader announce the promise twice. */}
        <section className="sheet pt-10 pb-14 md:pt-16 md:pb-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
            <div className="order-1 min-w-0">
              <h1 className="font-serif text-balance text-ink lg:max-w-[24ch]">
                Drill the opening. <br className="hidden sm:block" />
                Then find out what you actually play.
              </h1>
              <p className="mt-5 max-w-[52ch] font-serif text-[18px] leading-[1.6] text-ink-2">
                Opening Lab turns the first dozen moves of your openings into spaced-repetition cards,
                then reads your chess.com and lichess games to show which openings you actually face — and
                where you leave your book.
              </p>

              {/* The promise. Two sentences, no hedging, no asterisk. */}
              <p className="mt-6 max-w-[46ch] border-l-2 border-forest pl-4 font-serif text-[19px] leading-[1.45] font-medium text-ink">
                Free to use. Free forever. No trial, no paid tier, no account limits.
              </p>

              <div className="mt-8">
                <Ctas />
              </div>
              <p className="diagram-caption mt-4">
                Fourteen openings to start with, seven as White and seven as Black, and room for more.
              </p>
            </div>

            {/* The crawlable summary. Hidden from sighted readers because the three
                sections below already say all of it at length; present in the DOM
                because a summarising crawler only reads what is written down. It
                states facts, all of which are true of the app as it stands. */}
            <div className="sr-only">
              <h2>What Opening Lab is</h2>
              <p>
                Opening Lab is a free chess opening trainer for club players. It drills the first
                twelve moves of fourteen openings — the Italian Game, Scotch Game, Vienna Game,
                London System, Queen&rsquo;s Gambit, English Opening and Ruy Lopez as White, and the
                Caro-Kann, French Defense, Sicilian Najdorf, Scandinavian, King&rsquo;s Indian,
                Nimzo-Indian and Slav Defense as Black — as 283 spaced-repetition positions, one
                card per position rather than one per line. It imports your games from chess.com
                and Lichess, or takes a pasted PGN, and groups them by the opening they actually
                reach, so you can see which lines you face, how often, how you score in them, and
                where your games leave the lines you have drilled. There is no engine review and no
                blunder count: the gap it finds is a gap in your repertoire. It is free to use,
                free forever, with no trial, no paid tier and no account limits.
              </p>
            </div>

            <figure className="order-2 min-w-0">
              <div className="mx-auto w-full max-w-[520px] lg:mr-0 lg:ml-auto">
                <Board fen={ITALIAN_FEN} orientation="white" size="lg" enabled={false} />
                <figcaption className="diagram-caption mt-3 text-center lg:text-left">
                  Diagram — Black to move after 3.Bc4. One of 14 openings in the library.
                </figcaption>
              </div>
            </figure>
          </div>
        </section>

        {/* 3. What it does */}
        <section aria-labelledby="what-it-does" className="sheet">
          <div className="border-t border-rule-2 py-10 md:py-14">
            <SectionHead
              id="what-it-does"
              title="What it actually does"
              line="Three things, in the order you will use them."
            />
            <dl className="border-t border-rule">
              {FEATURES.map((f) => (
                <div
                  key={f.term}
                  className="grid gap-2 border-b border-rule py-5 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10"
                >
                  <dt className="min-w-0 font-serif text-[15px] leading-[1.5] font-semibold text-ink">
                    {f.term}
                  </dt>
                  <dd className="prose min-w-0 font-serif text-[15px] leading-[1.65] text-ink-2">{f.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* 4. How it works */}
        <section aria-labelledby="how-it-works" className="sheet">
          <div className="pb-10 md:pb-14">
            <SectionHead
              id="how-it-works"
              title="How it works"
              line="Three steps. The first one takes ten minutes."
            />
            <ol className="list-none border-t border-rule">
              {STEPS.map((s, i) => (
                <li
                  key={s.title}
                  className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 border-b border-rule py-5 md:grid-cols-[2.5rem_220px_minmax(0,1fr)] md:gap-10"
                >
                  <span
                    aria-hidden="true"
                    className="font-serif text-[20px] leading-[1.2] text-forest tabular-nums"
                  >
                    {i + 1}.
                  </span>
                  <div className="min-w-0 md:contents">
                    <h3 className="font-serif text-[18px] leading-[1.35] font-medium text-ink">{s.title}</h3>
                    <p className="prose mt-1.5 min-w-0 font-serif text-[15px] leading-[1.65] text-ink-2 md:mt-0">
                      {s.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 4b. Why it is free. No top rule: the last row of "how it works"
            already ruled the line above this one. */}
        <section aria-labelledby="why-free" className="sheet">
          <div className="pb-10 md:pb-14">
            <SectionHead
              id="why-free"
              title="Why it is free"
              line="And why that is not going to change."
            />
            <div className="prose max-w-[62ch] min-w-0">
              <p className="font-serif text-[16px] leading-[1.65] text-ink-2">
                Opening Lab is self-hosted: it runs on one machine, on its own database, and there
                is no hosting bill to recoup and no investor to repay. Your games and your progress
                live in your own database, so keeping them costs nothing that a subscription would
                have to cover.
              </p>
              <p className="mt-3 font-serif text-[16px] leading-[1.65] text-ink-2">
                So there is no paid tier, no trial that runs out, and no plan to introduce one.
                That promise is written into the{' '}
                <Link
                  to="/terms"
                  className="text-forest underline underline-offset-2 hover:text-forest-2"
                >
                  terms of service
                </Link>
                .
              </p>
            </div>
          </div>
        </section>

        {/* 5. Closing band */}
        <section aria-labelledby="start" className="sheet">
          <div className="flex flex-col gap-6 border-t border-rule-2 py-10 md:flex-row md:items-end md:justify-between md:gap-10 md:py-14">
            <div className="min-w-0">
              <h2 id="start" className="font-serif text-[28px] leading-[1.15] font-[550] text-ink">
                Start with one opening.
              </h2>
              <p className="prose mt-2 font-serif text-[16px] leading-[1.55] text-ink-2">
                Ten minutes a week is enough to hold a dozen lines. You can add the rest later.
              </p>
            </div>
            <div className="shrink-0">
              <Ctas />
            </div>
          </div>
        </section>
      </main>

      {/* 6. Footer */}
      <footer className="border-t border-rule-2">
        <div className="sheet flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-5">
          <p className="min-w-0 font-serif text-[12.5px] text-ink-3">
            Opening Lab. A drill room for the first twelve moves.
          </p>
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[11.5px] text-ink-3"
          >
            <Link
              to="/login"
              title="Sign in to Opening Lab"
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              title="Create a free Opening Lab account"
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              Create account
            </Link>
            <Link
              to="/terms"
              title="Opening Lab terms of service"
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              Terms<span className="sr-only"> of service</span>
            </Link>
            <Link
              to="/privacy"
              title="Opening Lab privacy policy"
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              Privacy<span className="sr-only"> policy</span>
            </Link>
            <span className="tabular-nums">{year}</span>
          </nav>
        </div>
      </footer>
    </div>
  )
}
