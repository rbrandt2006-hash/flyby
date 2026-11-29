import { useEffect } from "react";

/**
 * The terms live in one place: landing/terms-of-service.html, a plain page at
 * flybyai.net/terms-of-service.html (a real page, not an app route, for the
 * same reason as the privacy policy: Google's OAuth verification checks it on
 * the app's own domain). This route just sends people there.
 */
export default function Terms() {
  useEffect(() => {
    window.location.replace(`${import.meta.env.BASE_URL}terms-of-service.html`);
  }, []);
  return null;
}
