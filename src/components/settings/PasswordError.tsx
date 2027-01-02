/** Why the password wasn't saved, and the emailed link when that is the way on. */
export default function PasswordError({ error, offerLink, sendingLink, emailLink }: {
  error: string | null
  offerLink: boolean
  sendingLink: boolean
  emailLink: () => Promise<void>
}) {
  if (!error) return null
  return (
    <div role="alert" className="text-sm text-red-600">
      <p>{error}</p>
      {offerLink && (
        <button
          type="button"
          onClick={() => void emailLink()}
          disabled={sendingLink}
          className="mt-1 cursor-pointer font-semibold text-accent underline underline-offset-2 hover:text-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
        >
          {sendingLink ? 'Sending…' : 'Email me a link'}
        </button>
      )}
    </div>
  )
}
