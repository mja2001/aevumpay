import Link from "next/link";

const features = [
  { title: "Real-time streaming", text: "Payroll accrues every second, so contractors can claim what they have earned at any moment." },
  { title: "Atomic 3-way split", text: "Each claim is routed to tax, savings, and net payout in a single on-chain transaction." },
  { title: "Employer controls", text: "Pause, resume, or cancel a stream at any time, with cliffs and vesting built in." },
];

const steps = [
  { title: "Connect your wallet", text: "Connect MetaMask and switch to QDay Aevum (Chain ID 44005)." },
  { title: "Launch a stream", text: "Approve tUSD8 and set the recipient, amount, duration, and cliff." },
  { title: "Claim and auto-split", text: "The recipient claims, and the vault splits the payout automatically." },
];

const faqs = [
  { q: "What is tUSD8?", a: "The settlement token used for payroll streams on the QDay Aevum testnet." },
  { q: "What is a cliff?", a: "A delay before any funds become claimable. After the cliff, vesting continues linearly." },
  { q: "What happens if an employer pauses or cancels?", a: "Pausing stops accrual until resumed. Canceling ends the stream." },
  { q: "Who sets the split rule?", a: "The recipient configures tax and savings percentages and vault addresses for their stream." },
];

const card = "rounded-2xl border border-slate-800 bg-slate-900/80 p-6";

export default function Landing() {
  return (
    <main className="mx-auto max-w-6xl space-y-24 px-4 py-8">
      <header className="flex items-center justify-between border-b border-cyan-500/20 pb-6">
        <span className="bg-gradient-to-r from-cyan-300 via-blue-400 to-purple-400 bg-clip-text text-2xl font-bold text-transparent">
          QStream Vault
        </span>
        <nav className="flex items-center gap-6 text-sm text-slate-400">
          <a href="#features" className="hover:text-cyan-300">Features</a>
          <a href="#how" className="hover:text-cyan-300">How it works</a>
          <a href="#faq" className="hover:text-cyan-300">FAQ</a>
          <Link href="/" className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 font-semibold text-slate-950">
            Open app
          </Link>
        </nav>
      </header>

      <section className="space-y-6 pt-10 text-center">
        <h1 className="text-5xl font-extrabold tracking-tight md:text-6xl">
          Payroll, <span className="text-cyan-300">streamed and split.</span>
        </h1>
        <p className="mx-auto max-w-xl text-lg text-slate-400">
          Programmable real-time payroll on QDay Aevum with atomic tax, savings, and net payout routing.
        </p>
        <div className="flex justify-center gap-4">
          <Link href="/" className="rounded-xl bg-cyan-500 px-6 py-3 font-semibold text-slate-950 hover:bg-cyan-400">
            Launch app
          </Link>
          <a href="#how" className="rounded-xl border border-slate-700 px-6 py-3 font-semibold hover:border-cyan-500/50">
            Learn more
          </a>
        </div>
      </section>

      <section id="features" className="scroll-mt-24 grid gap-6 md:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className={card}>
            <h3 className="text-lg font-semibold text-cyan-300">{f.title}</h3>
            <p className="mt-2 text-slate-400">{f.text}</p>
          </div>
        ))}
      </section>

      <section id="how" className="scroll-mt-24">
        <h2 className="mb-8 text-center text-3xl font-bold">How it works</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className={card}>
              <span className="mb-3 grid h-9 w-9 place-items-center rounded-full bg-cyan-500 font-bold text-slate-950">
                {i + 1}
              </span>
              <h3 className="text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-slate-400">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-24">
        <h2 className="mb-8 text-center text-3xl font-bold">FAQ</h2>
        <div className="space-y-3">
          {faqs.map((f) => (
            <details key={f.q} className={card}>
              <summary className="cursor-pointer font-semibold">{f.q}</summary>
              <p className="mt-3 text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-800 py-10 text-center text-sm text-slate-500">
        &copy; 2026 QStream Vault. Built on QDay Aevum testnet.
      </footer>
    </main>
  );
}
