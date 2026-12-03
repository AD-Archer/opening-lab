// The two legal documents, on one route pair: /terms and /privacy.
//
// Set as a printed document: masthead, a short lede, a contents list in the
// margin on wide screens, and one column of ruled sections. Every section has a
// real id and an anchor, so a support reply can point at paragraph, not at a
// page. The text is meant to be read by a person, so it is written in sentences
// rather than in the usual block of capital letters.
//
// These policies describe *this* instance of the app, which is self-hosted: the
// operator of the server is the data controller. The two placeholders below —
// the contact address and the governing law clause in the terms — are the only
// things an operator has to fill in.
//
// TODO(operator): replace PRIVACY_EMAIL with a real address you read.
// TODO(operator): replace the governing-law placeholder in the terms, section
//                 "governing law", with your jurisdiction.
import type { JSX, ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PAGE_SEO, Seo } from '../components/Seo'
import { useAuth } from '../lib/auth-context'

const PRIVACY_EMAIL = 'privacy@example.com'
const EFFECTIVE = '2 December 2026'
const UPDATED = '2 December 2026'

type Section = { id: string; title: string; body: ReactNode }

/* ------------------------------------------------------------- primitives */

const Tick = ({ children }: { children: ReactNode }) => (
  <li className="relative pl-4 before:absolute before:top-[0.72em] before:left-0 before:h-px before:w-2.5 before:bg-ink-4">
    {children}
  </li>
)

const Row = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="grid gap-1 border-b border-rule py-3.5 md:grid-cols-[168px_minmax(0,1fr)] md:gap-6">
    <dt className="font-serif text-[15px] leading-[1.45] font-semibold text-ink">{term}</dt>
    <dd className="min-w-0 text-[15.5px] leading-[1.6] text-ink-2">{children}</dd>
  </div>
)

// A section that is a single paragraph. The others compose their own blocks.
const P = ({ children }: { children: ReactNode }) => <p>{children}</p>

/* -------------------------------------------------------------- privacy */

const PRIVACY: Section[] = [
  {
    id: 'the-short-version',
    title: 'The short version',
    body: (
      <P>
        Opening Lab is a chess opening trainer that stores what it needs to show you your own
        positions, your own progress and your own games. That is the whole of it. There is no
        analytics product behind this page, no advertising network and no data broker, because
        there is no company here: this is a self-hosted project, run by whoever gave you the
        address. Your data sits in one database on their server, and you can ask for a copy or ask
        for it to be removed.
      </P>
    ),
  },
  {
    id: 'what-is-stored',
    title: 'What is stored',
    body: (
      <>
        <p>
          Everything below belongs to your account and is only read back to you. Nothing in this
          list is public, and nothing in it is visible to another user of the app.
        </p>
        <dl className="mt-4 border-t border-rule">
          <Row term="Account">
            Your email address, an optional display name, and the date the account was created.
            The email is used to sign in and for nothing else.
          </Row>
          <Row term="Password">
            A hash of your password, produced with scrypt and a random per-account salt. The
            password itself is never written down and cannot be recovered from the hash. Even with
            full access to the database, the operator cannot read your password.
          </Row>
          <Row term="Passkeys">
            For each passkey you register: a public key, a credential id, a counter, the transport
            hints the device reports, and a label you choose. The private key stays in your
            authenticator — the secure enclave of your phone or laptop — and never leaves it. The
            server holds only the half that is useless without your device.
          </Row>
          <Row term="Review history">
            Which cards you have answered, when, what grade you gave, how long you took, and the
            schedule those answers produced. This is what makes the drilling work, and losing it
            would mean starting the repertoire over.
          </Row>
          <Row term="Imported games">
            The games fetched from chess.com or Lichess, or pasted in as PGN: players, result,
            date, time control, ratings, ECO code, opening name and the move list. Only the games
            belonging to the username you entered are fetched and kept.
          </Row>
          <Row term="Opening requests">
            If you ask for an opening to be added: the opening name, the side you play, your note
            and your email address, so the operator can tell you when it ships.
          </Row>
          <Row term="Settings">
            Board theme, drill speed, imported usernames and the other preferences on the settings
            page. A board theme is not personal information, but it is yours and it is kept with
            the rest.
          </Row>
          <Row term="Sessions">
            A row per signed-in device: a hash of the session token, the expiry date, and the
            browser&rsquo;s user-agent and IP address. The token itself is never stored, so the
            table cannot be used to impersonate anyone.
          </Row>
        </dl>
      </>
    ),
  },
  {
    id: 'where-it-lives',
    title: 'Where it lives, and who can see it',
    body: (
      <>
        <p>
          All of it lives in a PostgreSQL database on the server the operator runs the app on. The
          app is self-hosted: it is not a service with a head office, and the operator of this
          instance is the person who answers for the data in it.
        </p>
        <ul className="mt-3 space-y-2 text-[15.5px] leading-[1.6] text-ink-2">
          <Tick>Your data is not sold, rented or traded.</Tick>
          <Tick>
            It is not shared with third parties, because there are no third parties receiving it.
          </Tick>
          <Tick>
            There is no analytics script, no session recorder, no heat map, no A/B testing service
            and no advertising network anywhere in the app.
          </Tick>
          <Tick>
            Backups, if the operator makes them, are copies of the same database on the same
            infrastructure, under the same rules as this document.
          </Tick>
        </ul>
        <p className="mt-4">
          One honest exception, and it is a small one: the page loads its two typefaces from Google
          Fonts. That request goes from your browser to Google, which sees your IP address and
          browser version when it answers. Nothing about your account or your games is sent with
          it. An operator who would rather remove even that can serve the fonts from the same
          server; the app does not need Google for anything else.
        </p>
      </>
    ),
  },
  {
    id: 'chess-sites',
    title: 'chess.com and Lichess',
    body: (
      <>
        <p>
          Importing games is the one thing that reaches outside the server. When you type a
          username and press import, the server calls the public chess.com or Lichess API to list
          that player&rsquo;s games, then stores the games locally so the app can sort them by
          opening without calling out again.
        </p>
        <p className="mt-3">
          From those sites&rsquo; side, the request looks like it comes from the operator&rsquo;s
          server, not from your browser: they see the server&rsquo;s IP address and the username
          you asked about. Your email address, password and review history are never part of that
          request. What chess.com or Lichess records about its own visitors is governed by their
          privacy policies, not this one.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies',
    body: (
      <>
        <p>
          The app sets exactly one cookie: <span className="notation">ol_session</span>. It holds
          the session token that keeps you signed in, it is httpOnly so scripts cannot read it, it
          is SameSite=Lax so another site cannot use it to make requests as you, and it expires
          after thirty days of use. Blocking it does not degrade the app — it simply means you
          cannot sign in.
        </p>
        <p className="mt-3">
          There are no tracking cookies, no advertising cookies, no third-party cookies and no
          consent banner, because there is nothing to consent to. Nothing is stored in
          localStorage except your local mirror of the drill schedule and your board settings.
        </p>
      </>
    ),
  },
  {
    id: 'retention',
    title: 'How long it is kept',
    body: (
      <>
        <p>
          Account data, review history, imported games and settings are kept for as long as the
          account exists. They are not aged out or archived elsewhere.
        </p>
        <ul className="mt-3 space-y-2 text-[15.5px] leading-[1.6] text-ink-2">
          <Tick>
            Expired sessions are deleted as they lapse and swept on every server start.
          </Tick>
          <Tick>Pending passkey challenges are deleted when they expire, after five minutes.</Tick>
          <Tick>
            Opening requests keep your email address after the request is answered, so the operator
            can reply; ask and that is removed too.
          </Tick>
        </ul>
      </>
    ),
  },
  {
    id: 'deleting-your-data',
    title: 'Deleting your data',
    body: (
      <>
        <p>
          There is no delete button yet, and this page will not pretend otherwise. To have your
          account and everything attached to it removed, email the operator at the address at the
          foot of this page from the address you signed up with, and ask.
        </p>
        <p className="mt-3">
          What happens then: the account row is deleted, and the review history, cards, imported
          games, imports, settings and passkeys go with it in the same statement — the database is
          built so that deleting a user cascades. It is done within thirty days of the request, and
          you get a reply when it is done. If you would rather keep the account and lose only the
          games or only the history, say so, and only that is deleted.
        </p>
      </>
    ),
  },
  {
    id: 'exporting-your-data',
    title: 'Getting a copy of your data',
    body: (
      <>
        <p>
          Ask, and you get everything above as machine-readable files: a JSON dump of the account,
          the review history and the settings, and a PGN of every imported game, which any chess
          program can open. Expect it within thirty days, usually much sooner. There is no charge.
        </p>
        <p className="mt-3">
          The opening library itself — the lines, the explanations — is written into the app, not
          into your account, so it is not part of an export. It ships with the source anyway.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <P>
        The app is not directed at children, and an account should not be created for anyone under
        the age at which they can agree to this kind of thing where they live. If an account was
        made for a child, ask and it will be deleted.
      </P>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <P>
        If what the app stores or who it talks to changes, this page changes with it, and the
        &ldquo;last updated&rdquo; date at the top moves. Anything that would widen what is
        collected will be described here before it takes effect, not after. The repository keeps
        the history, so an older version of this page can be read at any time.
      </P>
    ),
  },
  {
    id: 'contact',
    title: 'Who to ask',
    body: (
      <>
        <p>
          This instance of Opening Lab is run by its operator, who is the person responsible for
          the data described here. Questions, deletion requests and export requests all go to the
          same address.
        </p>
        {/* TODO(operator): put a real, monitored address here before going live. */}
        <p className="mt-3">
          <span className="notation">{PRIVACY_EMAIL}</span>
          <span className="mt-1 block font-serif text-[13.5px] text-ink-3 italic">
            Placeholder address — the operator of this instance must replace it.
          </span>
        </p>
      </>
    ),
  },
]

/* ---------------------------------------------------------------- terms */

const TERMS: Section[] = [
  {
    id: 'free-forever',
    title: 'Free, and staying free',
    body: (
      <>
        <p className="font-serif text-[17px] leading-[1.55] font-medium text-ink">
          Opening Lab is free to use and will remain free. There is no paid tier, no trial, and no
          plan to introduce one.
        </p>
        <p className="mt-3">
          That is a promise about the product, not a marketing line with conditions attached. The
          app is self-hosted: one person runs it on their own machine or their own small server, so
          there is no hosting bill to recover and no investors waiting for a return. There are no
          account limits, no feature held back for a subscriber, and no advertising — the review
          history you build up is yours and stays available to you.
        </p>
      </>
    ),
  },
  {
    id: 'the-service',
    title: 'What this service is',
    body: (
      <>
        <p>
          Opening Lab is a chess opening trainer. It turns the lines of an opening into
          spaced-repetition cards, explains each move, and reads your imported games to show which
          openings you actually face. It is a study tool. It is not an engine, it does not give
          engine evaluations, and nothing it says is advice about a game you are playing for
          rating.
        </p>
        <p className="mt-3">
          This particular installation is run by its operator, not by the authors of the software.
          It may be moved, updated, restarted, taken down for a while, or retired — ideally with
          notice, but the software is offered as it is, from someone&rsquo;s server, and there is
          no uptime guarantee attached to it.
        </p>
      </>
    ),
  },
  {
    id: 'as-is',
    title: 'Provided as is',
    body: (
      <P>
        The service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without
        warranty of any kind, express or implied, including any warranty that it will be
        uninterrupted, error-free, or fit for a particular purpose. The opening lines are believed
        to be correct and are checked against the rules of chess, but a mistake in a line, a
        schedule or an explanation is always possible, and the app is not a substitute for your
        own study, a coach, or a tournament rulebook.
      </P>
    ),
  },
  {
    id: 'accounts',
    title: 'Your account',
    body: (
      <>
        <ul className="space-y-2 text-[15.5px] leading-[1.6] text-ink-2">
          <Tick>
            You are responsible for what happens under your account, and for keeping your password
            to yourself. Use a password you do not use anywhere else; the server stores only a hash,
            so it cannot remind you what it was.
          </Tick>
          <Tick>
            A passkey is bound to the device and the browser profile that created it. Registering
            one on a laptop does not create one on a phone, and clearing a browser can lose one.
            Keep a password as well, so a lost device is an inconvenience rather than a lockout.
          </Tick>
          <Tick>
            One account per person. Do not create accounts for other people or hand your session to
            someone else.
          </Tick>
          <Tick>
            If you believe someone else has access to your account, change the password — that ends
            every other signed-in session — and remove any passkey you do not recognize.
          </Tick>
        </ul>
      </>
    ),
  },
  {
    id: 'acceptable-use',
    title: 'Using it reasonably',
    body: (
      <>
        <p>
          This runs on someone&rsquo;s server, on their bandwidth and their electricity. Use it the
          way you would use a friend&rsquo;s kitchen.
        </p>
        <ul className="mt-3 space-y-2 text-[15.5px] leading-[1.6] text-ink-2">
          <Tick>
            Do not hammer the API, script bulk requests, or work around the rate limits on sign-in
            and import. Those limits exist to keep the instance up for everyone.
          </Tick>
          <Tick>
            Do not scrape the app, mirror it wholesale, or use it as a backend for another product.
          </Tick>
          <Tick>
            Do not try to reach another user&rsquo;s data, another user&rsquo;s session, or the
            database. Every query in the app is scoped to the signed-in account; circumventing that
            is a breach of these terms even when it would be technically easy.
          </Tick>
          <Tick>
            Do not probe, overload, or attempt to break the authentication, and do not use the
            request form to send abuse, advertising or anything unlawful.
          </Tick>
          <Tick>
            An account used this way can be suspended or removed, and the data with it, without
            notice. That is the only circumstance in which access is withdrawn.
          </Tick>
        </ul>
      </>
    ),
  },
  {
    id: 'your-content',
    title: 'What you put in',
    body: (
      <>
        <p>
          The games you import and the notes you write stay yours. You are giving the operator
          permission to store and process them for one purpose: running the app for you. That is
          the whole license — no right to publish them, no right to sell them, no right to use them
          to train anything.
        </p>
        <p className="mt-3">
          Importing games assumes they are games you are entitled to import: your own, or public
          games from a site whose terms allow it. Do not paste in games you have no right to
          possess.
        </p>
      </>
    ),
  },
  {
    id: 'opening-data',
    title: 'About the chess content',
    body: (
      <>
        <p>
          The opening lines and their explanations are written for this project from public chess
          literature — the published theory of named openings, which is not anyone&rsquo;s
          property. ECO codes are a standard classification. Nothing here is copied out of a
          commercial course.
        </p>
        <p className="mt-3">
          Opening Lab is an independent project. It is not affiliated with, endorsed by, or
          connected to chess.com or Lichess. Those names appear in the app only to say where an
          import comes from, and both remain the trademarks of their owners.
        </p>
      </>
    ),
  },
  {
    id: 'liability',
    title: 'Limits on liability',
    body: (
      <P>
        To the extent the law allows, the operator of this instance is not liable for indirect or
        consequential losses arising from your use of the app — a lost game, a lost rating, a lost
        afternoon — nor for data lost to a disk failure, a bad backup or a mistake in the code.
        Where liability cannot be excluded, it is limited to what you have paid to use the app,
        which is nothing. Nothing here tries to exclude liability for fraud or for anything else
        that cannot lawfully be excluded.
      </P>
    ),
  },
  {
    id: 'ending',
    title: 'Stopping',
    body: (
      <P>
        You can stop using the app whenever you like, and ask for your data to be deleted as
        described in the privacy policy. The operator can close an account that breaches the
        acceptable-use section above, or retire the instance entirely; in the latter case there
        will be a reasonable attempt to say so first, and a chance to export.
      </P>
    ),
  },
  {
    id: 'changes-to-terms',
    title: 'Changes to these terms',
    body: (
      <P>
        These terms will change as the app does. The date at the top of the page is the date of the
        version you are reading, and every earlier version remains in the repository. If a change
        is material — say, something that affects who can see your games — the app asks you to
        agree again before you carry on, and your agreement is recorded with a timestamp. Correcting
        a typo does not require a new agreement, and this page will not claim it does.
      </P>
    ),
  },
  {
    id: 'governing-law',
    title: 'Governing law',
    body: (
      <>
        {/* TODO(operator): fill in the jurisdiction that applies to the server this
            instance runs on, and delete the note below. */}
        <p>
          <span className="text-ink-4">
            Placeholder — the operator of this instance must state the jurisdiction whose law
            governs these terms, and where any dispute would be heard.
          </span>
        </p>
        <p className="mt-3">
          Until that is filled in: these terms are a plain description of how a self-hosted study
          tool is run, written in good faith, and a disagreement about them should start as an
          email to the address below rather than as anything else.
        </p>
      </>
    ),
  },
  {
    id: 'contact-terms',
    title: 'Who to ask',
    body: (
      <>
        <p>Questions about these terms, or about the privacy policy, go to one address.</p>
        {/* TODO(operator): put a real, monitored address here before going live. */}
        <p className="mt-3">
          <span className="notation">{PRIVACY_EMAIL}</span>
          <span className="mt-1 block font-serif text-[13.5px] text-ink-3 italic">
            Placeholder address — the operator of this instance must replace it.
          </span>
        </p>
      </>
    ),
  },
]

/* ------------------------------------------------------------------ page */

const DOCS = {
  '/terms': {
    title: 'Terms of Service',
    lede: 'What this app is, what it promises, and what it asks of you. Short enough to read in one sitting, which is the point.',
    sections: TERMS,
    other: { to: '/privacy', label: 'Privacy Policy' },
  },
  '/privacy': {
    title: 'Privacy Policy',
    lede: 'What Opening Lab stores, where it is, who can see it, and how to get it back or have it deleted.',
    sections: PRIVACY,
    other: { to: '/terms', label: 'Terms of Service' },
  },
} as const

export default function Legal(): JSX.Element {
  const { pathname } = useLocation()
  const { user, loading } = useAuth()
  const doc = DOCS[pathname === '/privacy' ? '/privacy' : '/terms']

  // Where "back" goes depends on who is reading. The consent screen sends a
  // gated user here first, so they are sent back to it rather than to a page
  // the gate would immediately bounce them off. Nothing is offered until the
  // session has resolved, so the label cannot change under the reader.
  const back = loading
    ? null
    : !user
      ? { to: '/', label: 'Back to the front page' }
      : !user.hasAcceptedTerms
        ? { to: '/accept-terms', label: 'Back to the consent screen' }
        : { to: '/dashboard', label: 'Back to the app' }

  return (
    <div className="flex min-h-full flex-col break-words">
      {/* One component, two documents: the route picks the metadata. */}
      <Seo {...(pathname === '/privacy' ? PAGE_SEO.privacy : PAGE_SEO.terms)} />
      <header className="border-b border-rule-2">
        <div className="sheet flex items-center justify-between gap-3 py-3 md:py-4">
          <Link
            to="/"
            className="min-w-0 font-serif text-[19px] leading-tight font-semibold whitespace-nowrap text-ink"
          >
            Opening&thinsp;Lab
          </Link>
          {back && (
            <Link
              to={back.to}
              className="inline-flex min-h-9 shrink-0 items-center font-sans text-[12.5px] text-ink-3 transition-colors hover:text-ink"
            >
              {back.label}
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1">
        <div className="sheet pt-9 pb-16 md:pt-14">
          <div className="grid gap-10 lg:grid-cols-[168px_minmax(0,1fr)] lg:gap-16">
            <article className="min-w-0 lg:order-2">
              <header className="max-w-[68ch]">
                <h1 className="text-balance text-ink">{doc.title}</h1>
                <p className="mt-4 font-serif text-[18px] leading-[1.6] text-ink-2">{doc.lede}</p>
                <p className="mt-5 border-t border-rule pt-3 font-sans text-[11.5px] leading-[1.5] text-ink-3">
                  Effective {EFFECTIVE}. Last updated {UPDATED}. Opening Lab is a self-hosted, open
                  project: the operator of this server is the party responsible for it.
                </p>
              </header>

              <div className="mt-2 max-w-[68ch]">
                {doc.sections.map((s, i) => (
                  <section
                    key={s.id}
                    aria-labelledby={s.id}
                    className="border-b border-rule py-7 last:border-b-0"
                  >
                    {/* The anchor link lives beside the heading, not inside it. Inside,
                        its "#" became part of the heading's accessible name and of the
                        document outline a crawler reads ("1Free, and staying free#"). */}
                    <div className="group flex items-baseline gap-2">
                      <h2
                        id={s.id}
                        className="scroll-mt-8 font-serif text-[20px] leading-[1.25] font-[550] text-ink"
                      >
                        <span
                          aria-hidden="true"
                          className="mr-2 font-sans text-[12px] align-middle tabular-nums text-ink-4"
                        >
                          {i + 1}
                        </span>
                        {s.title}
                      </h2>
                      <a
                        href={`#${s.id}`}
                        aria-label={`Link to ${s.title}`}
                        className="font-sans text-[12px] text-ink-4 no-underline opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-forest focus-visible:opacity-100"
                      >
                        #
                      </a>
                    </div>
                    <div className="mt-2.5 font-serif text-[16px] leading-[1.65] text-ink">
                      {s.body}
                    </div>
                  </section>
                ))}
              </div>

              <footer className="mt-8 max-w-[68ch] border-t border-rule-2 pt-5">
                <p className="font-serif text-[15px] leading-[1.6] text-ink-2">
                  Also worth reading:{' '}
                  <Link
                    to={doc.other.to}
                    className="text-forest underline underline-offset-2 hover:text-forest-2"
                  >
                    the {doc.other.label}
                  </Link>
                  .
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                  {back && (
                    <Link
                      to={back.to}
                      className="inline-flex min-h-9 items-center font-sans text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-ink"
                    >
                      {back.label}
                    </Link>
                  )}
                  <button
                    type="button"
                    className="inline-flex min-h-9 cursor-pointer items-center font-sans text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-ink"
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  >
                    Back to the top
                  </button>
                </div>
              </footer>
            </article>

            {/* The contents are a margin note. A printed page puts them beside
                the text, not above it, and on a phone the numbered headings do
                the same job as you scroll. */}
            <nav
              aria-label="Contents"
              className="hidden min-w-0 lg:order-1 lg:sticky lg:top-8 lg:block lg:self-start"
            >
              <p className="border-t border-rule-2 pt-2.5 font-sans text-[11.5px] font-medium text-ink-3">
                Contents
              </p>
              <ol className="mt-2.5 space-y-1.5 lg:mt-3">
                {doc.sections.map((s, i) => (
                  <li key={s.id} className="min-w-0">
                    <a
                      href={`#${s.id}`}
                      className="flex gap-2 font-sans text-[12.5px] leading-[1.4] text-ink-3 transition-colors hover:text-ink"
                    >
                      <span
                        aria-hidden="true"
                        className="w-4 shrink-0 tabular-nums whitespace-nowrap text-ink-4"
                      >
                        {i + 1}
                      </span>
                      <span className="min-w-0">{s.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </div>
        </div>
      </main>

      <footer className="border-t border-rule-2">
        <div className="sheet flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5">
          <p className="min-w-0 font-serif text-[12.5px] text-ink-3">
            Opening Lab. Free to use, and free to keep.
          </p>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link
              to="/terms"
              aria-current={pathname === '/terms' ? 'page' : undefined}
              className="font-sans text-[11.5px] text-ink-3 underline-offset-2 hover:text-ink hover:underline"
            >
              Terms
            </Link>
            <Link
              to="/privacy"
              aria-current={pathname === '/privacy' ? 'page' : undefined}
              className="font-sans text-[11.5px] text-ink-3 underline-offset-2 hover:text-ink hover:underline"
            >
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
