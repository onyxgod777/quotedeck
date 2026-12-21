import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card notfound">
      <h1 className="page-title">Page not found</h1>
      <p className="page-sub" style={{ marginBottom: 18 }}>
        This quote, invoice or client does not exist.
      </p>
      <Link className="btn btn-primary" href="/">
        Back to dashboard
      </Link>
    </div>
  );
}
