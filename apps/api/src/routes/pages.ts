import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';

/**
 * Public web pages Google Play and the App Store need as links:
 *   GET /privacy             privacy policy
 *   GET /delete-account      delete an account from the web (email code, then delete)
 *   GET /delete-account.js   the page's script (served as a file so the default CSP holds)
 */

const UPDATED = '28 November 2026';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(title: string, body: string, script?: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${esc(title)} · Zenith</title>
<style>
  :root { --bg:#0b0e13; --card:#161a21; --line:#242932; --text:#ecedf1; --muted:#9aa0ac; --violet:#8b5cf6; --lime:#ccff00; --red:#ff5a5f; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:16px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width:680px; margin:0 auto; padding:40px 16px 64px; }
  .brand { display:flex; align-items:center; gap:10px; font-weight:700; margin-bottom:28px; }
  .mark { width:32px; height:32px; border-radius:9px; background:var(--card); border:1px solid var(--line); display:grid; place-items:center; }
  h1 { font-size:32px; line-height:1.15; letter-spacing:-0.02em; margin:0 0 6px; }
  h2 { font-size:19px; margin:32px 0 8px; }
  p, li { color:var(--muted); }
  b, strong { color:var(--text); font-weight:600; }
  ul { padding-left:20px; }
  a { color:var(--violet); }
  .updated { font-size:14px; color:var(--muted); margin:0 0 24px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:20px; margin-top:20px; }
  label { display:block; font-size:14px; font-weight:600; color:var(--muted); margin-bottom:6px; }
  input { width:100%; height:48px; border-radius:12px; border:1px solid var(--line); background:var(--bg); color:var(--text); padding:0 14px; font-size:16px; }
  input:focus { outline:2px solid var(--violet); outline-offset:1px; }
  button { margin-top:12px; width:100%; height:48px; border:0; border-radius:12px; background:var(--violet); color:#fff; font-size:16px; font-weight:600; cursor:pointer; }
  button.danger { background:var(--red); }
  button:disabled { opacity:.5; cursor:default; }
  .status { min-height:24px; margin:12px 0 0; font-size:14px; }
  .error { color:var(--red); }
  .ok { color:var(--lime); }
  [hidden] { display:none !important; }
</style>
</head>
<body> 
<main>
  <div class="brand"><span class="mark"><svg width="18" height="18" viewBox="0 0 24 24" fill="#ccff00" aria-hidden="true"><path d="M3 13h2.79l4.31-8.21 1.18 8.96 3.22-4.09 3.33 3.34H21v2h-4l-2.33-2.33-4.75 6.06-.98-7.42L7 15H3z"/></svg></span>Zenith</div>
${body}
</main>
${script ? `<script src="${script}"></script>` : ''}
</body>
</html>`;
}

function privacyPage(supportEmail?: string) {
  const contact = supportEmail
    ? `<a href="mailto:${esc(supportEmail)}">${esc(supportEmail)}</a>`
    : 'the contact email on our store listing';
  return layout(
    'Privacy policy',
    `<h1>Privacy policy</h1>
<p class="updated">Last updated ${UPDATED}</p>
<p>Zenith is a habit tracker. This page explains what data the app collects, why, and how you control it. Questions: ${contact}.</p>

<h2>What we collect</h2>
<ul>
  <li><b>Account:</b> your email address, the name you add, and your settings (step goal, active-minutes goal, reminder time, time zone).</li>
  <li><b>Habits:</b> the habits you create, what you log each day, and when you use a streak shield.</li>
  <li><b>Health data:</b> only if you allow it, daily step counts and active minutes from Health Connect or Apple Health. Daily totals stay on your phone. If you track a steps habit, its daily step count is saved with your habits. Zenith never writes to Health Connect or Apple Health.</li>
  <li><b>Crash reports:</b> when the app has an error, details of the error, your device model, system version, app version and account id. For errors, a short screen recording with all text and images hidden.</li>
  <li><b>Server logs:</b> IP address and request details, kept briefly for security and to fix problems.</li>
</ul>

<h2>What we do not do</h2>
<ul>
  <li>No ads, and we never sell your data.</li>
  <li>No tracking across other apps or websites.</li>
  <li>No access to your location, contacts, camera, microphone or photos.</li>
</ul>

<h2>How we use it</h2>
<ul>
  <li>To run the app and keep your habits in sync across your devices.</li>
  <li>To email you sign-in codes.</li>
  <li>To find and fix crashes.</li>
</ul>

<h2>Services we use</h2>
<p>These companies process data only to provide their service to us:</p>
<ul>
  <li><b>Supabase:</b> database and sign-in.</li>
  <li><b>Resend:</b> sends sign-in code emails.</li>
  <li><b>Railway:</b> hosts our server.</li>
  <li><b>Sentry:</b> crash reports.</li>
</ul>

<h2>Security</h2>
<p>All data travels over encrypted connections (HTTPS). The database can only be reached through our server, and each account can only read its own data. You can also lock the app with Face ID, a fingerprint or your passcode.</p>

<h2>How long we keep it</h2>
<p>We keep your data while you have an account. When you delete your account, your account, habits and logs are deleted from our database straight away. Crash reports are deleted automatically by Sentry within 90 days. Server logs are kept for a short time only.</p>

<h2>Your choices</h2>
<ul>
  <li><b>Export:</b> Profile &rarr; Export my data gives you a CSV of every habit and log.</li>
  <li><b>Change:</b> edit your name, habits and settings in the app at any time.</li>
  <li><b>Delete:</b> Profile &rarr; Delete account in the app, or <a href="/delete-account">delete your account on the web</a>.</li>
  <li><b>Health data:</b> turn off access in your phone's settings at any time.</li>
</ul>

<h2>Children</h2>
<p>Zenith is not meant for children under 13, and we do not knowingly collect their data.</p>

<h2>Changes</h2>
<p>If this policy changes, we will update this page and the date at the top.</p>`,
  );
}

function deletePage(supportEmail?: string) {
  const help = supportEmail ? ` Need help? Email <a href="mailto:${esc(supportEmail)}">${esc(supportEmail)}</a>.` : '';
  return layout(
    'Delete your account',
    `<h1>Delete your Zenith account</h1>
<p>This permanently deletes your account, habits and history from our servers. It cannot be undone.${help}</p>
<p>In the app: <b>Profile &rarr; Delete account</b>. Or do it here:</p>

<div class="card">
  <form id="step-email">
    <label for="email">Account email</label>
    <input id="email" type="email" autocomplete="email" required>
    <button type="submit">Email me a code</button>
  </form>

  <form id="step-code" hidden>
    <label for="code">Code sent to <span id="sent-to"></span></label>
    <input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" required>
    <button type="submit">Confirm it's me</button>
  </form>

  <div id="step-confirm" hidden>
    <p><b>Delete this account and all its data?</b></p>
    <button id="delete" class="danger" type="button">Delete my account</button>
  </div>

  <p id="status" class="status" role="status" aria-live="polite"></p>
</div>

<h2>What is deleted</h2>
<p>Your account, name, settings, habits, daily logs and streak shields, from every device. Crash reports are deleted automatically by Sentry within 90 days. See the <a href="/privacy">privacy policy</a>.</p>`,
    '/delete-account.js',
  );
}

// Runs in the browser. Uses the same API as the app: email code, verify, then DELETE /v1/me.
const deleteScript = `(() => {
  const $ = (id) => document.getElementById(id);
  const status = $('status');
  let email = '';
  let token = '';

  const say = (text, kind) => { status.textContent = text; status.className = 'status' + (kind ? ' ' + kind : ''); };
  const show = (id) => ['step-email', 'step-code', 'step-confirm'].forEach((s) => { $(s).hidden = s !== id; });
  async function call(method, path, body, auth) {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (auth) headers.Authorization = 'Bearer ' + auth;
    const res = await fetch('/v1' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error && data.error.message) || 'Something went wrong. Try again.');
    return data;
  }
  async function busy(form, fn) {
    const button = form.querySelector('button');
    button.disabled = true;
    try { await fn(); } catch (e) { say(e.message, 'error'); } finally { button.disabled = false; }
  }

  $('step-email').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.target, async () => {
      email = $('email').value.trim().toLowerCase();
      say('Sending…');
      await call('POST', '/auth/email/start', { email });
      $('sent-to').textContent = email;
      show('step-code');
      say('');
      $('code').focus();
    });
  });

  $('step-code').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.target, async () => {
      say('Checking…');
      const res = await call('POST', '/auth/email/verify', { email, code: $('code').value.replace(/\\D/g, '') });
      token = res.accessToken;
      show('step-confirm');
      say('');
    });
  });

  $('delete').addEventListener('click', (e) => {
    busy(e.target.parentElement, async () => {
      say('Deleting…');
      await call('DELETE', '/me', null, token);
      $('step-confirm').hidden = true;
      say('Your account and all its data have been deleted.', 'ok');
    });
  });
})();
`;

export async function pageRoutes(app: FastifyInstance, config: Config) {
  const privacy = privacyPage(config.supportEmail);
  const del = deletePage(config.supportEmail);
  app.get('/privacy', async (_req, reply) => reply.type('text/html; charset=utf-8').send(privacy));
  app.get('/delete-account', async (_req, reply) => reply.type('text/html; charset=utf-8').send(del));
  app.get('/delete-account.js', async (_req, reply) => reply.type('text/javascript; charset=utf-8').send(deleteScript));
}
