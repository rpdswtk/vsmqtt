---
name: prepare-release
description: Prepare a semantic-version release by updating the changelog and package version, then create a release commit. Use when asked to prepare a release or create a release commit.
---

# Prepare a release

Prepare the next release in this repository and commit the release changes.

1. **Choose the release version.**
   - If the user gave an explicit version, use it.
   - Otherwise, before asking, inspect the commits and changes since the most recent release tag and assess their release severity: breaking changes recommend `major`, backward-compatible features recommend `minor`, and fixes or maintenance recommend `patch`. Then ask the user to choose `major`, `minor`, or `patch`, state which level you recommend, and briefly cite the relevant commits or changes. Treat the assessment as a recommendation, not a decision; do not change files until the user chooses. Calculate the next version from the current version in the root `package.json`, following semantic versioning.
   - Use a valid `MAJOR.MINOR.PATCH` version. Do not guess the release level or silently choose a prerelease.

2. **Review changes since the last release.**
   - Read the existing changelog and inspect commits and changes since the most recent release tag. Follow the repository's existing changelog filename, casing, and formatting.
   - Summarize user-facing changes accurately and concisely under the new version, using the current date in the same `YYYY-MM-DD` format as existing release headings. Preserve the changelog's existing ordering and section conventions. For this repository's changelog, append the new release entry after the previous releases.
   - Exclude dependency-only updates when there are other meaningful changes. If dependency updates are the only changes, add one generic dependency-update entry; do not identify specific dependencies or versions.
   - If the available history or diff does not make the user-facing changes clear, ask the user what should be included before editing the changelog. Do not invent release notes.

3. **Create the release branch.**
   - Before making release edits, ensure the worktree is clean and switch to an up-to-date `main` branch. Fetch from the configured remote and fast-forward `main` to `origin/main` when safe; do not overwrite local commits or uncommitted changes. If `main` cannot be safely synchronized, stop and ask the user how to proceed.
   - Create and switch to `prepare-release-<version>` from that up-to-date `main` (for example, `prepare-release-1.8.4`). Make the release changes and commit on this branch.

4. **Update release metadata.**
   - Set the root `package.json` version to the selected release version.
   - If a root `package-lock.json` exists, run `npm install --package-lock-only --ignore-scripts` after updating `package.json` to sync its root version metadata. Review the lockfile diff and ensure only the top-level `version` and `packages[""].version` changed; do not include dependency version changes.

5. **Review and commit.**
   - Preserve unrelated user changes; if existing changes overlap the changelog or version metadata, do not overwrite or include them without resolving the overlap with the user.
   - Verify the version is valid, the JSON parses, and the diff contains only the intended release notes and version metadata.
   - Stage only the release files you changed. Do not include unrelated staged or unstaged changes.
   - Create a commit with the exact message `Prepare <version> release`, substituting the selected version (for example, `Prepare 1.8.4 release`).
