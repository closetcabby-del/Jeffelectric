# Residential SEO follow-through — December 21, 2026

This change builds on the city-to-service links released in PR #23. GitHub Pages serves the static root files. The separate application and deployment configuration are outside this change.

## Content and crawl paths

- Add a Houston overhead-service project page using the scope and photographs already published on the panel-replacement page. The source establishes Houston, a 200-amp exterior panel, meter socket, roof-mounted mast, conductors, two grounding rods, permitting and inspection within that job's scope. It does not establish a street address, homeowner name, completion date, price, outage duration or inspection outcome. None is added.
- Link the project from the existing gallery, panel page, service-upgrade page and four city pages; include it in the sitemap.
- Add three distinct planning questions to each city page. Do not claim offices or project locations in those cities. Links to the case study identify it as a Houston example.
- Expand existing diagnostic answers and provide standby-generator planning questions. No new fixed price, first-visit promise, whole-home capacity guarantee, dealer status, emergency availability or commercial positioning.
- Improve gallery explanations of visible EV and standby equipment; route standby interest to the standby service page while retaining the portable-generator alternative.

## Measurement and performance

- Add the existing GA4/Ads initialization and `lead-tracking.js` to the standalone noindex generator questionnaire. It previously called the existing lead hook after a receipt without loading that hook. Keep the form, endpoint, field names, questionnaire logic and noindex directive intact. Only the existing private `page_path` action parameters are used.
- Resize the oversized logo downloads while retaining their existing PNG URLs, transparency and displayed design. Retain the original assets in Git history.
- Leave the phone number, customer chat, reviews, intake routing, form logic and existing account settings unchanged. Do not enable dynamic call forwarding or add a new analytics identifier.

## Indexing observations

The December 21 URL Inspection responses for the 200-amp URL varied between `Discovered - currently not indexed` and `URL is unknown to Google`. There is no verified prior indexed baseline for this URL. Its public page and sitemap are accessible, and robots.txt allows crawling. These observations do not establish a deindexing event or its cause. The earlier indexing request was accepted December 15; no repeat request is part of this commit. Indexing is controlled by Google, and the newly published crawl paths require recrawling before their effect can be assessed.

## Release and rollback

Review the changed static pages and asset sizes, run the existing static/mock suites, and check phone/desktop layouts and local mocked receipt states before merge. Publishing is a separate consequential step. After deployment, verify all changed URLs, the new canonical/sitemap entry, link destinations and questionnaire tag presence. Re-run mobile Lighthouse against production and report lab results separately from real-user Core Web Vitals; no field-data pass is implied. Roll back by reverting this commit and republishing. Do not delete Analytics history or change intake destinations.

## Evidence

- Existing project scope: https://jeffelectric.online/electrical-panel-replacement.html#overhead-service-rebuild
- Existing project summary: https://jeffelectric.online/200-amp-service-upgrade.html#project
- Existing public project photos: https://jeffelectric.online/our-work.html
- Existing standby scope: https://jeffelectric.online/standby-generator-installation.html

Directory corrections, business-record verification and organic-versus-booked-job limitations are tracked in the private SEO audit. No directory claim, outreach, purchase or customer test submission is part of this source change.
