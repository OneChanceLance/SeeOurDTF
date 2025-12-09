import React, { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  List,
  ListItem,
  CircularProgress,
} from "@mui/material";
import { onAuthStateChanged, sendEmailVerification } from "firebase/auth";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

const VerificationReminder = () => {
  const [currentUser, setCurrentUser] = useState(null);
  const [requireReverify, setRequireReverify] = useState(false);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [userDocRef, setUserDocRef] = useState(null);

  useEffect(() => {
    let unsubscribeDoc = null;
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setDismissed(false);
      setStatus("");
      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }
      if (user) {
        const ref = doc(db, "users", user.uid);
        setUserDocRef(ref);
        unsubscribeDoc = onSnapshot(
          ref,
          (snap) => {
            const data = snap.data();
            setRequireReverify(Boolean(data?.requireEmailReverify));
          },
          (err) => {
            console.error("Verification reminder listener failed:", err);
            setRequireReverify(false);
          }
        );
      } else {
        setUserDocRef(null);
        setRequireReverify(false);
      }
    });
    return () => {
      unsubscribeDoc?.();
      unsubscribeAuth();
    };
  }, []);

  useEffect(() => {
    if (!requireReverify) {
      setDismissed(false);
      setStatus("");
    }
  }, [requireReverify]);

  useEffect(() => {
    const refreshUserIfNeeded = async () => {
      if (!currentUser || !requireReverify) return;
      try {
        await currentUser.reload();
      } catch (err) {
        console.error("auth reload failed for verification reminder:", err);
      }
    };
    refreshUserIfNeeded();
  }, [currentUser, requireReverify]);

  const shouldShow = useMemo(() => {
    if (!currentUser || !requireReverify || dismissed) return false;
    return !currentUser.emailVerified;
  }, [currentUser, requireReverify, dismissed]);

  const handleResend = async () => {
    if (!currentUser) return;
    setStatus("");
    setSending(true);
    try {
      await currentUser.reload();
      await sendEmailVerification(currentUser);
      setStatus(
        `New verification email sent to ${currentUser.email}. Please check your inbox.`
      );
    } catch (err) {
      console.error("resend verification failed:", err);
      setStatus(err?.message || "Unable to resend verification email.");
    } finally {
      setSending(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!currentUser) return;
    setChecking(true);
    setStatus("");
    try {
      await currentUser.reload();
      console.log(
        "[VerificationReminder] emailVerified after reload:",
        currentUser.emailVerified
      );
      if (currentUser.emailVerified) {
        if (userDocRef) {
          await updateDoc(userDocRef, { requireEmailReverify: false, emailVerified: true });
        }
        setRequireReverify(false);
        setStatus("Thank you! Your email is verified.");
      } else {
        setStatus(
          "We still show your email as unverified. Please click the verification link we sent."
        );
      }
    } catch (err) {
      console.error("verification check failed:", err);
      setStatus(err?.message || "Unable to check verification status.");
    } finally {
      setChecking(false);
    }
  };

  if (!shouldShow) {
    return null;
  }

  return (
    <Dialog open onClose={() => setDismissed(true)} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, color: "#4f5a38" }}>
        Please Verify Your Email
      </DialogTitle>
      <DialogContent dividers>
        <Typography sx={{ mb: 2, color: "#5a6872" }}>
          For your security, we need you to confirm ownership of{" "}
          <strong>{currentUser?.email}</strong>. Follow these steps:
        </Typography>
        <List sx={{ listStyleType: "decimal", pl: 3 }}>
          <ListItem sx={{ display: "list-item", color: "#4b5563" }}>
            Open your inbox for <strong>{currentUser?.email}</strong>.
          </ListItem>
          <ListItem sx={{ display: "list-item", color: "#4b5563" }}>
            Look for an email from <strong>cs@seeourdesigns.com</strong> with
            the subject “Verify your SODTF account”.
          </ListItem>
          <ListItem sx={{ display: "list-item", color: "#4b5563" }}>
            Click the <strong>Verify Email</strong> button in that email.
          </ListItem>
          <ListItem sx={{ display: "list-item", color: "#4b5563" }}>
            Return to this tab and click “I verified my email” below.
          </ListItem>
        </List>
        {status ? (
          <Typography sx={{ mt: 2, color: "#3c4b1a", fontSize: 14 }}>
            {status}
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions
        sx={{ flexWrap: "wrap", gap: 1, justifyContent: "flex-end", p: 2 }}
      >
        <Button
          onClick={handleResend}
          disabled={sending}
          variant="outlined"
          sx={{ borderColor: "#94c940", color: "#4f5a38" }}
        >
          {sending ? (
            <CircularProgress size={20} color="inherit" />
          ) : (
            "Resend Email"
          )}
        </Button>
        <Button
          onClick={handleCheckVerified}
          disabled={checking}
          variant="contained"
          sx={{
            backgroundColor: "#94c940",
            color: "#1f2a12",
            "&:hover": { backgroundColor: "#86b532" },
          }}
        >
          {checking ? (
            <CircularProgress size={20} color="inherit" />
          ) : (
            "I verified my email"
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default VerificationReminder;
