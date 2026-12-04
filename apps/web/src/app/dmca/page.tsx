export default function DMCAPage() {
  return (
    <div className="min-h-screen bg-bg px-6 pb-6 pt-20 md:px-12 md:pb-12">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-6">DMCA Agent &amp; Takedown Policy</h1>
        <p className="text-text-muted mb-8">
          FlameTv respects the intellectual property rights of others. If you believe your copyrighted work has been
          distributed on our platform without authorization, please submit a takedown notice to our designated DMCA agent.
        </p>

        <div className="bg-surface rounded-xl p-6 border border-border mb-8">
          <h2 className="text-xl font-semibold mb-4">Designated DMCA Agent</h2>
          <p className="mb-2">Contact our DMCA agent to submit a takedown notice:</p>
          <ul className="list-disc list-inside text-text-muted space-y-2 mb-4">
            <li>Email: <a href="mailto:dmca@flametv.example" className="text-primary hover:underline">dmca@flametv.example</a></li>
            <li>Subject line: "DMCA Takedown Notice"</li>
          </ul>
          <p className="text-sm text-text-muted">
            Please include all information required under 17 U.S.C. § 512(c)(3), including identification of the
            copyrighted work, the infringing material, your contact information, a good-faith statement, and your
            signature under penalty of perjury.
          </p>
        </div>

        <div className="bg-surface rounded-xl p-6 border border-border mb-8">
          <h2 className="text-xl font-semibold mb-4">Repeat Infringer Policy</h2>
          <p className="mb-4">FlameTv terminates the accounts of repeat infringers in appropriate circumstances. A user
          is considered a repeat infringer if they receive two or more valid takedown notices. Terminated accounts and
          their associated content are removed from the platform.</p>
        </div>

        <div className="bg-surface rounded-xl p-6 border border-border">
          <h2 className="text-xl font-semibold mb-4">Submit a Takedown</h2>
          <p className="text-sm text-text-muted mb-4">Use our <a href="/dmca/takedown" className="text-primary hover:underline">takedown form</a> to report copyright infringement.</p>
        </div>
      </div>
    </div>
  )
}
