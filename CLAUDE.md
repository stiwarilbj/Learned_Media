# Working in this repository

## Finish work all the way to the live website

When a task changes this repository, don't stop at a branch or an open pull request. Unless the user says otherwise:

1. Commit the change on a branch and bring it up to date with `main`.
2. From `Website`, run the checks that cover the change. For code changes, that includes at least `npm run typecheck`, `npm run test:generation`, `npm run test:prompts`, `npm run test:parity` and `npm run check:native-data`.
3. Open a pull request, resolve any review comments, and squash-merge it into `main`.
4. Wait for the "Deploy Learned Media website" workflow to succeed. Merging to `main` starts it.
5. Confirm that https://stiwarilbj.github.io/Learned_Media/release.json has the same `releaseId` as `Website/public/release.json` on `main`, and that the site loads.
6. Leave none of your own pull requests open.

Stop and ask the user before merging if a check fails and you can't fix the cause, if a review raises a decision that is theirs, or if the change goes beyond what they asked for. Don't merge or close pull requests that someone else opened unless the user asks.

## Release metadata

If a change touches `Website/app`, `Website/components`, `Website/lib`, `Website/workers`, `App/Sources` or `App/Resources/frontend`, run `node scripts/build-native-zz-release.mjs` from `Website` after the last edit. `npm run check:native-data` fails if this is out of date.
