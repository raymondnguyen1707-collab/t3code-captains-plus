/**
 * Runs in a page. Where the desktop app has no platform authenticator, a passkey request never
 * settles and the page's sign-in spins forever, so this refuses it at once and the page offers
 * another way in. Autofill requests stay: they wait in the background by design.
 */
export const REFUSE_STUCK_PASSKEYS = `(async () => {
  const Key = window.PublicKeyCredential;
  if (!Key || !navigator.credentials || window.__captainsPasskeys) return;
  window.__captainsPasskeys = true;
  if (await Key.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false)) return;
  for (const method of ["get", "create"]) {
    const native = navigator.credentials[method].bind(navigator.credentials);
    navigator.credentials[method] = (options) =>
      options?.publicKey && options.mediation !== "conditional"
        ? Promise.reject(new DOMException("Passkeys are not available here.", "NotAllowedError"))
        : native(options);
  }
  Key.isConditionalMediationAvailable = async () => false;
})()`;
