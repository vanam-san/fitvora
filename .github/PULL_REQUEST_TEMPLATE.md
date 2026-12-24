<!-- PR title must follow Conventional Commits, e.g. `feat(charts): add SVG export`. -->

## Summary

<!-- What does this pull request change? -->

## Motivation

<!-- Why is the change needed? Link the issue, e.g. "Closes #123". -->

## Changes

<!-- Important implementation details, new dependencies, affected pages or commands. -->

## Validation

<!-- List the checks you ran and their results. Do not tick a box you did not run. -->

- [ ] `bun run lint`
- [ ] `bun run typecheck`
- [ ] `bun run test`
- [ ] `bun run build`
- [ ] `cargo fmt --check`, `cargo clippy -- -D warnings` and `cargo test` (if Rust changed)
- [ ] `bun run emulator:check` (if UI or native code changed)
- [ ] Platforms built or run: <!-- e.g. debug APK on the emulator, release APK on a phone -->

## Risks and compatibility

<!-- Breaking changes, migrations, platform-specific behaviour, permissions or capabilities added. -->

## Checklist

- [ ] The title follows Conventional Commits; a breaking change uses `type!:` or a `BREAKING CHANGE:` footer.
- [ ] Release PR only (`chore(release): vX.Y.Z`): the bump comes from `bun run version:auto` and
      matches the commits since the last tag. Merging tags `vX.Y.Z` and starts the release; do
      not push the tag by hand.
- [ ] Tests were added or updated for changed behaviour.
- [ ] The website pages (`website/src/content/docs/`) match what people now see and do in the app, and
      `./scripts/docker.ps1 -Website bun run build` passes; or nothing changed for them.
- [ ] README, `CHANGELOG.md` (`[Unreleased]`) and affected `doc/` files are updated.
- [ ] Only Bun was used for JavaScript tooling; no other lockfiles were added.
- [ ] No secrets, keystores or credentials are included.
- [ ] Native features still degrade gracefully in the browser preview.
