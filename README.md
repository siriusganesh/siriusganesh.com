# siriusganesh.com

Personal portfolio for warehouse-robotics deployment — startup pilot
through enterprise production.

Source is public because the build is reproducible and the source itself
is part of what's being shown.

[Live site →](https://siriusganesh.com)

## Deliberate choices

- No client-side JS by default. One small script powers the nav dropdown;
  everything else is server-rendered at build.
- Lighthouse CI on every PR (mobile + desktop matrix). Budget enforced;
  scores attached to every merge.
- Image pipeline: HEIC source → responsive WebP variants, srcset + `sizes`
  tuned per slot, hero preloaded via imagesrcset.

## Local

Astro static site, deployed on Cloudflare Pages.

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # output in dist/
```

The coffee log is a separate site: [siriusganesh/coffee](https://github.com/siriusganesh/coffee).

Content in `src/data/*.ts`. Styles in `src/styles/global.css`.
Cloudflare setup in `DEPLOYMENT.md`.
