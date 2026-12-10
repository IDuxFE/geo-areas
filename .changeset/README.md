# Changesets

Prepare Changesets when the intended code has been reviewed and committed and a maintainer is preparing a release. Summarize the included changes in English and choose the appropriate semantic version bump. Routine development, documentation and CI changes do not require generating Changesets as they are made.

After notes reach main and validation succeeds, the Release workflow maintains a draft version PR when `RELEASE_ENABLED=true`. Maintainers review its version and CHANGELOG and manually rebase merge it. With `NPM_PUBLISH_ENABLED=true` and npm Trusted Publisher configured, the validated main commit then publishes through OIDC. Versioning alone does not publish. For manual version preparation use `pnpm version:release` on a release branch. See [maintainer setup](../.github/MAINTAINERS.md) and the [detailed release guide](../.github/RELEASING.zh.md).
