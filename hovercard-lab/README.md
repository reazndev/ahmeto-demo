# Hover card lab

Isolated playground for the reusable hover card. Nothing here touches the site (`src/`, port 4200).

    cd hovercard-lab && npx ng serve   # → http://localhost:4310

Files under `src/app/shared/` and `src/styles/` mirror the site's layout, so they can be copied
into `../src/` as they are. To wire it in: copy them, then add `@use 'styles/hover-card';` to
`src/styles.scss`.
