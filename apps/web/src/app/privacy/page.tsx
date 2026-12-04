export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-bg px-6 pb-6 pt-20 md:px-12 md:pb-12">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-6">Privacy Policy</h1>
        <p className="text-text-muted mb-8">Last updated: December 1, 2026</p>

        <div className="bg-surface rounded-xl p-6 border border-border space-y-5 text-sm text-text-muted">
          <p>
            FlameTv values your privacy. This policy describes what information we collect and how we use it.
          </p>
          <h3 className="font-semibold text-text mb-2">1. Information We Collect</h3>
          <p>We collect your email and profile information when you create an account. We do not sell
            your personal information.</p>
          <h3 className="font-semibold text-text mb-2">2. Watchlist &amp; Reports</h3>
          <p>Your watchlist and reports are stored in the app PostgreSQL database and are visible only to you
            (reports are visible to admins for moderation).</p>
          <h3 className="font-semibold text-text mb-2">3. Cookies &amp; Auth</h3>
          <p>FlameTv uses an httpOnly cookie to manage your authentication session. You may sign out at any time.</p>
          <h3 className="font-semibold text-text mb-2">4. Third Parties</h3>
          <p>We use a self-hosted PostgreSQL database and may embed content from legally distributable third-party sources.
            Those sources may collect their own data per their policies.</p>
          <h3 className="font-semibold text-text mb-2">5. Your Rights</h3>
          <p>You may access, correct, or delete your account data. Contact us to request deletion.</p>
        </div>
      </div>
    </div>
  )
}
