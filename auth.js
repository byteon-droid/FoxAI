```javascript
"use strict";

import { supabase } from "./supabase.js";

const SITE_URL = "https://byteon-droid.github.io/FoxAI/";
const RESET_URL = `${SITE_URL}reset-password.html`;

// Registrierung mit E-Mail und Passwort
export async function register(email, password, username) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        username: username.trim()
      },
      emailRedirectTo: SITE_URL
    }
  });

  if (error) throw error;
  return data;
}

// Anmeldung
export async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password
  });

  if (error) throw error;
  return data;
}

// GitHub-Anmeldung
export async function loginWithGitHub() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: SITE_URL
    }
  });

  if (error) throw error;
  return data;
}

// Abmeldung
export async function logout() {
  const { error } = await supabase.auth.signOut();

  if (error) throw error;
}

// Aktuelle Sitzung
export async function getSession() {
  const { data, error } = await supabase.auth.getSession();

  if (error) throw error;
  return data.session;
}

// Aktueller Benutzer
export async function getUser() {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  return data.user;
}

// Passwort zurücksetzen
export async function resetPassword(email) {
  const { data, error } =
    await supabase.auth.resetPasswordForEmail(
      email.trim(),
      {
        redirectTo: RESET_URL
      }
    );

  if (error) throw error;
  return data;
}

// Neues Passwort speichern
export async function changePassword(newPassword) {
  const { data, error } = await supabase.auth.updateUser({
    password: newPassword
  });

  if (error) throw error;
  return data;
}

// Passwortbestätigung erneut senden
export async function resendVerification(email) {
  const { data, error } = await supabase.auth.resend({
    type: "signup",
    email: email.trim(),
    options: {
      emailRedirectTo: SITE_URL
    }
  });

  if (error) throw error;
  return data;
}

// Änderungen am Anmeldestatus beobachten
export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange(
    (event, session) => {
      callback(event, session);
    }
  );

  return data.subscription;
}
```
