import { useEffect, useState } from "react";

interface HealthPayload {
  ok: boolean;
  build: string;
}

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [count, setCount] = useState(0);
  const [health, setHealth] = useState<string>("loading...");

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/healthz")
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as HealthPayload;
        if (active) {
          setHealth(JSON.stringify(data));
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setHealth(`error: ${err instanceof Error ? err.message : String(err)}`);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const navigate = (to: string, event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (window.location.pathname !== to) {
      window.history.pushState({}, "", to);
      setPathname(to);
    }
  };

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Time Finder spike</h1>

      <nav style={{ display: "flex", gap: "1rem", marginBottom: "1rem" }}>
        <a href="/" onClick={(e) => navigate("/", e)}>
          Home (/)
        </a>
        <a href="/about" onClick={(e) => navigate("/about", e)}>
          About (/about)
        </a>
      </nav>

      {pathname === "/about" ? (
        <section>
          <h2>About route</h2>
          <p>Client-side route rendered at <code>/about</code> via SPA fallback.</p>
        </section>
      ) : (
        <section>
          <h2>Home route</h2>
          <p>Current route: <code>{pathname}</code></p>
          <p>
            <button type="button" onClick={() => setCount((c) => c + 1)}>
              Count: {count}
            </button>
          </p>
          <p>
            <code>/healthz</code>: <strong data-testid="healthz">{health}</strong>
          </p>
        </section>
      )}
    </main>
  );
}
