---
name: publish-confluence-docs
description: Publish Markdown files from confluence_docs or an explicit file path to existing Confluence pages. Use when dry-running or updating Confluence from Markdown docs, including local image attachments and draw.io diagrams, without creating missing Confluence pages.
---

# Publish Confluence Docs

## Register And Invoke The Skill

Keep the skill in `.github/skills/publish-confluence-docs/`. The `name` in this file's frontmatter should match the directory name, and its `description` should explain when Copilot should select the skill. Keep `agents/openai.yaml` alongside it to provide Copilot's display name, short description, and default prompt; the prompt should reference `$publish-confluence-docs`.

In Copilot Chat, explicitly request it with a prompt such as:

> Use `$publish-confluence-docs` to update `hostmaster/Hostmaster_User_Documentation.md` in Confluence.

Copilot should follow the dry-run workflow below and only apply changes when the user explicitly requests a live update.

## Workflow

Use `scripts/publish_confluence_docs.py` from this skill for deterministic publishing.

1. Accept either batch publishing from a project `confluence_docs/` folder using `--project-root` or targeted publishing with `--file`.
2. Verify these environment variables before any lookup or update:
   - `CONFLUENCE_URL`
   - `CONFLUENCE_TOKEN`
   - `CONFLUENCE_NAMESPACE`
3. Run a dry run first. For the Hostmaster user documentation in GioLab:

```bash
poetry run python .github/skills/publish-confluence-docs/scripts/publish_confluence_docs.py \
  --file hostmaster/Hostmaster_User_Documentation.md
```

4. Review the reported Markdown path, extracted title, page existence, planned media attachments, and planned action.
5. If the dry run reports `action: update`, run with `--publish` only when the user explicitly asked to update Confluence:

```bash
poetry run python .github/skills/publish-confluence-docs/scripts/publish_confluence_docs.py \
  --file hostmaster/Hostmaster_User_Documentation.md \
  --publish
```

6. If the dry run reports `action: ask_create`, stop and ask whether the user wants a new page created.
   The current publisher does not create missing pages automatically.

The script auto-loads `.env` from the repository root.

## Run The Script Manually

Run commands from the repository root with the Poetry environment and the publisher's dependencies available. Set `CONFLUENCE_URL`, `CONFLUENCE_TOKEN`, and `CONFLUENCE_NAMESPACE` in the environment or in the repository-root `.env` file. Do not commit credentials in `.env`.

To preview one Markdown file:

```bash
poetry run python .github/skills/publish-confluence-docs/scripts/publish_confluence_docs.py \
  --file path/to/document.md
```

To preview all Markdown files under a project's `confluence_docs/` folder:

```bash
poetry run python .github/skills/publish-confluence-docs/scripts/publish_confluence_docs.py \
  --project-root /path/to/project
```

Review the title, page existence, media attachments, and `action` in the output. Only after confirming the plan and an explicit request to publish, repeat the same command with `--publish`. The script updates existing pages only; `action: ask_create` means it will not create the page.

## Rules

- Use the first Markdown H1 as the Confluence page title.
- Remove that first H1 from the published page body to avoid duplicate titles.
- Update only pages that already exist in `CONFLUENCE_NAMESPACE`.
- Report missing pages as `action: ask_create`; never create pages in this version.
- Treat `CONFLUENCE_NAMESPACE` as canonical. Report it as missing when it is not set.
- Preserve media behavior:
  - `.drawio` uploads editable draw.io source and renders as a draw.io macro.
  - Draw.io preview PNGs are uploaded when available or generated from a sibling `.drawio.json` spec.
  - `.png`, `.svg`, `.jpg`, and `.jpeg` upload as Confluence attachment images.
- Default to dry run. Do not use `--publish` unless the user explicitly requested live Confluence updates.

## Dependencies

Use the repository's Poetry environment to provide the publisher's Python dependencies.

Draw.io JSON preview generation uses `cairocffi==1.7.1` and the native Cairo library
(`libcairo.so.2` on Linux), including a usable system font. Pillow is not required.
Cairo and DejaVu Sans are installed in the repository's test and runtime images.
Cairo font metrics may produce small text-layout differences from older previews;
PNG dimensions, palette colors, and attachment naming are preserved.
