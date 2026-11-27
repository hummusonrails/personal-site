# Ben Greenberg’s portfolio design audit

Reviewed November 27, 2026. Readers visiting for a technical article and organizers assessing a speaker have different first questions. The homepage now gives each a direct route and shows work that helps answer the question. [Previous homepage](design-review/previous-desktop.webp) · [Desktop redesign](design-review/desktop.webp) · [Mobile redesign](design-review/mobile.webp) · [Dark theme](design-review/dark.webp)

## Recognized individual sites

| Portfolio | Recognition | Observation and application |
| --- | --- | --- |
| Bruno Simon | CSS Design Awards, Website of the Month, December 2025 | Driving through the portfolio lets visitors experience Simon’s creative development work immediately. For a speaker, a recording provides a comparable sample. Ben’s speaking page opens with the actual recording and identifies the session in its caption. [Award](https://cssdesignawards.com/wotm/brunos-portfolio/48599/) · [Portfolio](https://bruno-simon.com/) |
| Lynn Fisher | Website Design Awards, Site of the Day, July 19, 2025 | A compact contents page and plainly labeled work index give a varied career an easy point of entry. Ben’s portfolio uses a distinctive nameplate while keeping Writing, Speaking, Workshops, Book, and About legible as ordinary navigation. [Award](https://websitedesignawards.com/site/lynn-fisher) · [Project index](https://lynnandtonic.com/work/) |
| Josh W. Comeau | Website Design Awards, Site of the Day, July 7, 2025, and Site of the Month, July 2025 | Readers can judge the teaching by opening a titled tutorial and trying its demonstration. Ben’s homepage now links directly to three individual articles and gives his published book its own place alongside them. [Award](https://websitedesignawards.com/site/josh-w-comeau) · [Example tutorial](https://www.joshwcomeau.com/animation/css-vs-javascript/) |

## Findings and changes

- **The first screen identified a speaker, but gave little sense of the person.** The old keynote image, headline, and caption all communicated “on stage.” The redesign pairs an event portrait with “I teach what I build” and names the subjects visitors can explore. Cool white, near-black type, and a chartreuse underline connect the portfolio visually to Yalla DevRel. The two actions serve readers and event organizers.
- **The latest writing was buried.** Visitors passed a large introductory image and a five-length bio before reaching new articles. Three dated entries now follow the introduction, alongside the book. Visitors who want Ben’s background can still choose the length of the biography on About.
- **Parts of the recordings were obscured.** Illustrated curtains and audience silhouettes occupied space around and over the player. The new speaking page shows the selected session’s title and recording, with the invitation email and organizer media kit directly above.
- **The organizer’s route crossed several visual systems.** Writing, Speaking, the book, workshops, the media kit, and About now share the masthead typography, navigation, and light/dark palette. The media kit retains copyable bios and downloadable photos. The recognition list and longer speaker bios include the OpenAI Codex Ambassador role.
- **Large photographs and independent feeds increased loading cost.** The hero uses two local WebP sizes from the original event portrait. The book and mentoring image use smaller derivatives. The homepage requests its live YouTube and newsletter feeds concurrently and retains their existing fallback links.

## Measuring the result

For readers, compare visits from the homepage to individual articles and onward clicks to newsletter or book destinations across equivalent periods. For organizers, compare speaking-page visits, media-kit use, and actual invitations received. The existing analytics aggregate mail links by address, so speaking and general inquiries to the same address share a click count. The invitation inbox supplies the outcome. Segment by device and traffic source when comparing a release.
