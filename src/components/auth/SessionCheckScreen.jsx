/** Full-page status shown while a route guard checks the session cookie. */
export default function SessionCheckScreen({ message, error, onRetry }) {
  if (error) {
    return (
      <main className="landing-loading">
        <p role="alert">{error}</p>
        {onRetry ? (
          <button type="button" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </main>
    );
  }
  return (
    <main className="landing-loading" aria-live="polite">
      <span className="loading-mark">D</span>
      <p>{message}</p>
    </main>
  );
}
