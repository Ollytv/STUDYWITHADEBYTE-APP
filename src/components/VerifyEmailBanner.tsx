import { useState } from "react";
import { getAuth, sendEmailVerification } from "firebase/auth";

/**
 * Shows a notice with "Resend verification email" and "I've verified" buttons
 * while the signed-in user's email is not yet verified. Renders nothing once
 * the email is verified (or if nobody is signed in).
 *
 * Place it above your "Buy premium" button.
 */
export default function VerifyEmailBanner() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const user = getAuth().currentUser;
  if (!user || user.emailVerified) return null;

  const resend = async () => {
    setBusy(true);
    setMessage("");
    try {
      await sendEmailVerification(user);
      setMessage("Verification email sent to " + user.email + ". Check your inbox and spam folder.");
    } catch (e: any) {
      setMessage(
        e?.code === "auth/too-many-requests"
          ? "Too many requests. Wait a few minutes, then try again."
          : "Could not send the email. Try again later."
      );
    } finally {
      setBusy(false);
    }
  };

  // After clicking the link in the email, the old token still says "unverified".
  // This reloads the user and forces a fresh token, then refreshes the page.
  const refresh = async () => {
    setBusy(true);
    try {
      await user.reload();
      await user.getIdToken(true);
      window.location.reload();
    } catch {
      setMessage("Could not refresh. Sign out and sign back in.");
      setBusy(false);
    }
  };

  return (
    <div
      role="alert"
      style={{
        padding: "12px 16px",
        margin: "12px 0",
        borderRadius: 8,
        border: "1px solid #e0b84c",
        background: "#fff7dd",
        color: "#3d3200",
      }}
    >
      <p style={{ margin: "0 0 10px" }}>
        Verify your email ({user.email}) before buying premium.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={resend} disabled={busy}>
          Resend verification email
        </button>
        <button onClick={refresh} disabled={busy}>
          I've verified, refresh
        </button>
      </div>
      {message && <p style={{ margin: "10px 0 0" }}>{message}</p>}
    </div>
  );
}
