# whiture.com website

Static site for www.whiture.com, migrated from Blogger in December 2026. No dependencies: a small Node script generates every page.

## Commands

- `npm run build` builds the site into `dist/`
- `npm run preview` builds, then serves `dist/` at http://localhost:4321

## Where things live

- `src/apps.json` is the app catalogue. The home page, the Games and Apps pages, the category pages and one page per app are all generated from it.
- `src/testimonials.json` holds customer reviews shown on app pages, keyed by app slug. Each is a five-star store review quoted word for word, with the reviewer's public name, the store and the review date.
- `src/pages/*.html` are the hand-written pages: policies, contact and the 404 page.
- `src/layout.html` is the shared header and footer.
- `public/` is copied to the site root as-is (`styles.css`, `images/`, `favicon.ico`).
- `build.mjs` holds the navigation, the category list and the page templates.
- `archive/blogger-pages/` is the raw content pulled from Blogger, kept for reference. It is not published.

## Adding or changing an app

Edit its entry in `src/apps.json`:

| Field | Meaning |
|---|---|
| `slug` | URL name; the page is published at `/app/<slug>/` |
| `name`, `tagline` | Shown on cards and at the top of the app page |
| `categories` | Any of `board`, `puzzle`, `racing`, `utilities`, `stories`, `tamil`, `hindi`, `english` |
| `icon` | Path to a square image in `public/images/apps/` (256px is enough) |
| `description` | Plain text. Blank lines separate paragraphs, lines starting with `- ` or `. ` become bullets, and a short line in CAPITALS becomes a sub-heading |
| `appStore`, `playStore` | Store links; leave out whichever does not apply |
| `playDownloads` | Optional, for example `1M+`; shown on the app page |
| `featured` | `true` puts the app in the Featured row on the home page |
| `accountDeletion` | Optional path to a page explaining how to delete a player account; adds a link on the app page |
| `status` | `"rebuilding"` marks an app taken down for redevelopment: it shows a notice instead of store links. Remove it and add store links when the app is back |

## Hand-written pages

Each file in `src/pages/` starts with a comment block of `key: value` lines: `title` (required), `updated` (`YYYY-MM-DD`), and `showUpdated: true` to print "Last updated" under the heading. After changing a policy, update its `updated` date.

## URLs

Pages in `src/pages/` and the category pages are published under `/p/`, matching the old Blogger URLs (for example `/p/privacy.html`). These URLs are registered with the app stores and linked from inside the apps, so don't rename them.

## Hosting (Netlify)

www.whiture.com is served by Netlify, which builds this repository on every push to `master` using the settings in `netlify.toml` (build command `npm run build`, publish directory `dist`).

DNS for whiture.com stays at GoDaddy. Two records point at Netlify: `www` is a CNAME to `whi-domain-static-site.netlify.app`, and the bare domain (`@`) is an A record to Netlify's load balancer, `75.2.60.5`. GoDaddy's domain forwarding is switched off; leave it off, or Netlify cannot renew the certificate for the bare domain.

In Netlify, `www.whiture.com` is the primary domain and `whiture.com` redirects to it. Netlify issues and renews one Let's Encrypt certificate covering both names.

`wrangler.jsonc` is a spare config for deploying the same site as a Cloudflare Worker. It is not used by Netlify.
