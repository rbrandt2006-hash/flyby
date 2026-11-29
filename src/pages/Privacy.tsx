import { useEffect } from "react";

/**
 * The privacy policy lives in one place: landing/privacy-policy.html, a plain
 * page at flybyai.net/privacy-policy.html. It has to be a real page there
 * (not an app route) because Google's OAuth verification checks that the
 * policy loads on the app's own domain, and app routes on GitHub Pages are
 * served by 404.html. This route just sends people to it, so the app never
 * shows a second, different copy.
 */
export default function Privacy() {
  useEffect(() => {
    window.location.replace(`${import.meta.env.BASE_URL}privacy-policy.html`);
  }, []);
  return null;
}
