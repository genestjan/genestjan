# Track: website

Usually size M. One page, also with the booking calendar of a platform: `track-landing-page.md`. With logins, a shop or
bookings over several pages: use a platform that
looks after them (M). Own code for that part is L. On a page builder, also read `no-code.md`.

## Ask in stage 1

1. What should a visitor do in the end? Put the three most important visitor groups in order.
2. Which pages are really needed? Who writes and updates them after launch, how often?
3. Is there an old site? What works there, which addresses are linked or found in search?
4. Domain, hosting, email: what exists, in whose name, who can sign in?
5. Texts and pictures: what is there, what is missing, who delivers it by when?
6. Languages? Bookings, payments, newsletter, member area?

**Platform or code?** If the owner will change pages themselves every week, a system they already know beats perfect code.
A site that rarely changes can be static: free or cheap hosting, fast, little to break.

## Plan

- **Page map:** each page with its visitor, its question and its one action. A page without its own question goes.
- **Texts first,** at least for the start page and the most important offer. Missing texts are the most common reason why
  websites are late, so give them a date.
- **Old addresses:** list every old page with its new address, for the redirects. Forgotten redirects lose search visitors.
- **What the owner must be able to change** on their own, and how.
- **Search:** one topic per page, title and description, real headings, sitemap. Local business: name, address, hours,
  map, the same everywhere.

## Build

1. Look and building blocks once (stage 5), shown on the start page. Get the owner's OK for the look here, before ten pages
   use it.
2. Then the other pages from the same blocks.
3. Forms with protection against spam and a confirmation. Entries must also be saved somewhere, not only sent by email.
4. Test address is not listed by search engines. Write on the release list that this must be taken away.
5. Text in one place, pictures compressed, no fonts or scripts nobody uses.

## Checks

- [ ] `page_check.py` for every page
- [ ] Every page at 360 px and large, every menu opened on a phone
- [ ] Keyboard only: menu, forms and dialogs can be reached, and you can see where you are
- [ ] Each form sent once: arrived, saved, confirmation
- [ ] Speed of the start page and the heaviest page
- [ ] "Not found" page helps people back
- [ ] Old addresses lead to the right new pages
- [ ] Contact, privacy, terms and cookie notice are complete and true
- [ ] The owner changed a text on their own with the guide

## Release

Moving a domain: write down all current DNS records first, above all the ones for **email**. Lower the waiting time (TTL)
the day before. Change only what is needed. Then check website **and** email. Then: allow search engines, submit the
sitemap, try the redirects, `check_live.py` for a static site. Keep the old site for a few weeks.
