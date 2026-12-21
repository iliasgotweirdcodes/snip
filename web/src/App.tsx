export default function App() {
  return (
    <main className="page">
      <header><a className="brand" href="/">snip<span>.</span></a><span className="tagline">A little link goes a long way.</span></header>
      <section className="hero" aria-labelledby="title">
        <p className="eyebrow">LINKS, SIMPLIFIED</p>
        <h1 id="title">Make it <em>short.</em></h1>
        <p className="intro">A calm little home for your links. Shorten, share, and see where they go.</p>
        <div className="form-placeholder"><label htmlFor="url">Your long link</label><div><input id="url" type="url" placeholder="https://example.com/your-very-long-link" disabled /><button disabled>Shorten link <span aria-hidden="true">↗</span></button></div></div>
        <p className="note">No account needed to get started.</p>
      </section>
      <footer>Made for the links you want to share.</footer>
    </main>
  );
}
