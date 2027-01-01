import Link from "next/link";

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "24px",
        background: "var(--canvas, #f6f8f6)",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "480px",
          background: "#fff",
          border: "1px solid var(--line, #dfe5e0)",
          borderRadius: "18px",
          padding: "32px 28px",
          textAlign: "center",
          display: "grid",
          gap: "12px",
          justifyItems: "center",
        }}
      >
        <p className="eyebrow" style={{ margin: 0 }}>
          404 · Page not found
        </p>
        <h1 style={{ margin: 0, fontSize: "26px", color: "#26372d" }}>
          This page does not exist
        </h1>
        <p
          style={{
            margin: 0,
            color: "var(--ink-soft, #5f6f66)",
            fontSize: "14px",
            lineHeight: 1.6,
          }}
        >
          The page you are looking for may have been moved, removed, or the link
          may be incorrect.
        </p>
        <div
          style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
            justifyContent: "center",
            marginTop: "8px",
          }}
        >
          <Link className="primary-link" href="/" style={{ marginTop: 0 }}>
            Back to home
          </Link>
          <Link className="secondary-button" href="/login">
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
