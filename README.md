# BT Faces

A local Basis Theory directory and study game adapted from Shopify Faces. The study menu covers the full directory. Use **Directory and review** to check LinkedIn, photos, titles, and affiliation, leave update notes, or exclude a profile. Completed profiles leave the review queue. Excluded profiles can be restored.

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. The supplied roster and portraits live in the gitignored `local/roster.json`. Vite serves the file only in development on the loopback address. The production build excludes the roster. Keep the local folder out of commits and public deployments.

Review notes, checkmarks, and study progress are browser-local. The standalone HTML and this localhost version use separate browser storage, even if opened in the same browser. Export review CSV to keep a portable copy of your notes. Dictation depends on browser support and microphone permission.
