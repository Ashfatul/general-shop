"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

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
          500 · Unexpected error
        </p>
        <h1 style={{ margin: 0, fontSize: "26px", color: "#26372d" }}>
          Something went wrong
        </h1>
        <p
          style={{
            margin: 0,
            color: "var(--ink-soft, #5f6f66)",
            fontSize: "14px",
            lineHeight: 1.6,
          }}
        >
          An unexpected error occurred while loading this page. Try again or
          return to the home page.
        </p>
        {error.digest ? (
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              color: "var(--ink-soft, #5f6f66)",
            }}
          >
            Reference: <code>{error.digest}</code>
          </p>
        ) : null}
        <div
          style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
            justifyContent: "center",
            marginTop: "8px",
          }}
        >
          <button className="primary-button" onClick={() => reset()} type="button">
            Try again
          </button>
          <Link className="secondary-button" href="/">
            Back to home
          </Link>
        </div>
      </section>
    </main>
  );
}
