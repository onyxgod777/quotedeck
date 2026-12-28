"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { remindInvoice, sendInvoiceReminder } from "@/lib/actions";

export function RemindDialog({
  invoiceId,
  clientId,
  number,
  clientName,
  clientEmail,
  businessName,
  amount,
  dueDate,
  daysOverdue,
  mailConfigured,
  payUrl,
}: {
  invoiceId: string;
  clientId: string;
  number: string;
  clientName: string;
  clientEmail: string;
  businessName: string;
  amount: string;
  dueDate: string;
  daysOverdue: number | null;
  mailConfigured: boolean;
  payUrl?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  const overdueText =
    daysOverdue && daysOverdue > 0
      ? `was due on ${dueDate} and is now ${daysOverdue} day${daysOverdue === 1 ? "" : "s"} overdue`
      : `is due on ${dueDate}`;

  const [subject, setSubject] = useState(
    `Payment reminder: invoice ${number} from ${businessName}`
  );
  const [body, setBody] = useState(
    `Hi ${clientName},\n\nThis is a friendly reminder about invoice ${number} for ${amount}. The payment ${overdueText}.${
      payUrl ? `\n\nPay online: ${payUrl}` : ""
    }\n\nPlease let us know if you have any questions about this invoice. If you have already sent payment, please ignore this message.\n\nThank you,\n${businessName}`
  );

  async function logReminder() {
    const formData = new FormData();
    formData.set("id", invoiceId);
    await remindInvoice(formData);
    router.refresh();
  }

  async function handleCopy() {
    try {
      setBusy(true);
      setResult(null);
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      await logReminder();
      setCopied(true);
    } catch {
      setCopied(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleSend() {
    if (!clientEmail) return;
    try {
      setSending(true);
      setCopied(false);
      setResult(null);
      const formData = new FormData();
      formData.set("id", invoiceId);
      formData.set("subject", subject);
      formData.set("body", body);
      const res = await sendInvoiceReminder(formData);
      if (res.ok) {
        setResult({
          kind: "ok",
          text: `Email sent to ${clientEmail}. The reminder is logged on this invoice.`,
        });
        router.refresh();
      } else {
        setResult({
          kind: "err",
          text: res.error || "The email could not be sent. Please try again.",
        });
      }
    } catch {
      setResult({
        kind: "err",
        text: "The email could not be sent. Please try again.",
      });
    } finally {
      setSending(false);
    }
  }

  const mailtoHref = `mailto:${encodeURIComponent(clientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => {
          setCopied(false);
          setResult(null);
          setOpen(true);
        }}
      >
        Send reminder
      </button>

      {open ? (
        <div
          className="modal-backdrop no-print"
          onClick={() => setOpen(false)}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remind-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2 id="remind-title">Payment reminder</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>
            <p className="modal-note">
              Check the message. Send it by email, copy it, or open it in your
              email app. QuoteDeck records the reminder on this invoice.
            </p>
            {!clientEmail ? (
              <div className="banner banner-warn">
                This client has no email address yet.{" "}
                <Link href={`/clients/${clientId}`}>Add an email</Link> to open
                the message in your email app.
              </div>
            ) : !mailConfigured ? (
              <div className="banner banner-warn">
                Sending email is not set up on this site yet. Use copy or open
                the message in your email app.
              </div>
            ) : null}
            <label className="field">
              <span>Subject</span>
              <input
                className="input"
                value={subject}
                onChange={(event) => {
                  setSubject(event.target.value);
                  setResult(null);
                }}
              />
            </label>
            <label className="field">
              <span>Message</span>
              <textarea
                className="textarea"
                rows={9}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  setResult(null);
                }}
              />
            </label>
            {copied ? (
              <div className="banner banner-success">
                Message copied and reminder logged.
              </div>
            ) : null}
            {result ? (
              <div
                className={`banner ${
                  result.kind === "ok" ? "banner-success" : "banner-error"
                }`}
              >
                {result.text}
              </div>
            ) : null}
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCopy}
                disabled={busy || sending}
              >
                {busy ? "Working…" : "Copy message"}
              </button>
              {clientEmail ? (
                <a
                  className={`btn ${
                    mailConfigured ? "btn-secondary" : "btn-primary"
                  }`}
                  href={mailtoHref}
                  onClick={(event) => {
                    event.preventDefault();
                    logReminder().finally(() => {
                      window.location.href = mailtoHref;
                      setOpen(false);
                    });
                  }}
                >
                  Open in email app
                </a>
              ) : null}
              {clientEmail && mailConfigured ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSend}
                  disabled={sending || busy}
                >
                  {sending ? "Sending…" : "Send email"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
