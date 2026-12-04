export default function TermsPage() {
  return (
    <div className="min-h-screen bg-bg px-6 pb-6 pt-20 md:px-12 md:pb-12">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-6">Terms of Service</h1>
        <p className="text-text-muted mb-8">Last updated: December 1, 2026</p>

        <div className="bg-surface rounded-xl p-6 border border-border space-y-5 text-sm text-text-muted">
          <p>
            Welcome to FlameTv. By accessing or using our streaming service, you agree to these Terms of Service. If you
            do not agree, you may not use the service.
          </p>
          <h3 className="font-semibold text-text mb-2">1. Legally Distributable Content Only</h3>
          <p>FlameTv only hosts and links to content that is legally distributable (public domain, Creative Commons, or
            properly licensed). We do not host copyrighted files — only metadata, attribution, and links.</p>
          <h3 className="font-semibold text-text mb-2">2. User Conduct</h3>
          <p>You agree not to upload, link to, or distribute content you do not have rights to. You may not abuse the
            reporting or takedown systems.</p>
          <h3 className="font-semibold text-text mb-2">3. Reports &amp; Takedowns</h3>
          <p>Users may report content. Valid DMCA takedown notices result in removal. Repeat infringers have accounts
            terminated per our Repeat Infringer Policy.</p>
          <h3 className="font-semibold text-text mb-2">4. No Warranty</h3>
          <p>The service is provided "as is" without warranties. We do not guarantee availability or accuracy of
            content.</p>
          <h3 className="font-semibold text-text mb-2">5. Limitation of Liability</h3>
          <p>FlameTv is not liable for indirect, incidental, or consequential damages arising from use of the service.</p>
          <h3 className="font-semibold text-text mb-2">6. Termination</h3>
          <p>We may suspend or terminate accounts that violate these Terms or applicable law.</p>
        </div>
      </div>
    </div>
  )
}
