# OpenPlan3D in AI HOME

Source: [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D), commit `4cd0f5b`, MIT, see `LICENSE`.
Taken: the 3D scene code (`src/lib`) and the models it needs. Not taken: the editor's own screens, Firebase, Google Analytics, project import and export, tests and docs.

Changed for AI HOME:

- `src/viewer.ts` (new) replaces `ThreeViewer.svelte` and `index.html` replaces the SvelteKit page: `window.aiHomeViewer` shows a house the Mini App hands over (`shared/open-plan.ts`), tells which room, wall or piece was tapped, moves the camera, and gives pictures. It has no buttons of its own; the Mini App owns them all (`src/components/House3D.tsx`).
- `src/finish.ts` (new): walls and floors with the same Poly Haven photos (CC0) that the drawing computer uses; called from `sceneRooms.ts` and `sceneWalls.ts`.
- `src/pieces.ts` (new): furniture from Kenney's models (CC0) in the real sizes of the plan, and pieces and carpets from `shared/piece-shapes.ts` and `shared/carpet.ts`, so that the phone and the catalog show the same thing.
- `sceneOpenings.ts`: the colour of the window frames can be chosen.
- `textureFiles.ts`: only our own photos. `i18n/index.ts`: no language packs, no text of OpenPlan3D is shown.
- `src/paths.ts` (new) stands in for SvelteKit's `$app/paths`. Built with Vite alone under `/uy-3d/` into the Mini App's `dist`.
- `tooling/pictures.mjs` (new) makes the small pictures of the furniture in `public/mebel` from these models.
- Finished furniture models are loaded one by one from the app's `mebel3d/` folder (`readyBase` in `src/pieces.ts`), packed with meshopt; `tooling/ready.mjs` makes their pictures. The furniture drawn in `shared/piece-*.ts` took the place of four Kenney models, which were removed.

To update: copy `src/lib` and `static/models` from a newer version and repeat these changes.
