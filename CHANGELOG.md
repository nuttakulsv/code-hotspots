# Changelog

## [0.1.0] - 2026-10-02

### Added

- `code-hotspots [path]` CLI: hotspots (change frequency × indentation complexity), knowledge islands, bus factor by directory, change coupling and an author summary from the git history.
- Rename tracking, `.mailmap` support, author alias merging and bot filtering.
- Default ignore list for lockfiles, manifests, build output, generated files and prose, plus `--exclude` and `.hotspotsignore` in gitignore syntax.
- Reports: terminal tables, `--format json|csv`, and `-o` for a self-contained HTML report with a zoomable treemap, an SVG treemap, CSV and JSON.
- `analyze()` and the renderers as a library API.
