export function AppSkeleton({ slow = false }: { slow?: boolean }) {
  return (
    <div className="shell appSkeleton" aria-busy="true">
      <header>
        <nav aria-label="Main navigation">
          <a className="brand" href="#" aria-label="Twiggy Genie home">
            <img src="/mark.svg" alt="" width="36" height="36" />
            <span>
              Twiggy <em>Genie</em>
            </span>
          </a>
          <div className="grow" />
          <div className="skeleton skNav" aria-hidden="true" />
        </nav>
      </header>
      <main>
        <section className="skConversation">
          <div className="skWelcome" aria-hidden="true">
            <div className="skeleton skLine skShort" />
            <div className="skeleton skTitle" />
            <div className="skeleton skTitle skMedium" />
            <div className="skeleton skLine skMedium" />
          </div>
          <div className="skComposer" aria-hidden="true">
            <div className="skeleton skLine skMedium" />
            <div className="skeleton skLine skShort" />
          </div>
          <div className="skPicks" aria-hidden="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div className="skeleton skCard" key={i} />
            ))}
          </div>
          <p role="status">
            {slow
              ? 'Genie is waking up. The first visit can take about a minute.'
              : 'Opening Genie…'}
          </p>
        </section>
        <aside className="skCart" aria-hidden="true">
          <div className="skeleton skLine skMedium" />
          <div className="skeleton skBag" />
          <div className="skeleton skCheckout" />
        </aside>
      </main>
    </div>
  )
}
