from __future__ import annotations

import argparse
import html
import json
import math
import os
import re
import sys
import tempfile
import time
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from atlassian import Confluence
import cairocffi as cairo
from defusedxml.ElementTree import ParseError, parse
from dotenv import load_dotenv
from markdown_it import MarkdownIt
from requests.exceptions import ConnectionError as RequestsConnectionError
from requests.exceptions import HTTPError

DEFAULT_CONFLUENCE_EXPAND = "space,version,_links"
PAGE_LOOKUP_EXPAND = "version"
CONFLUENCE_NAMESPACE_ENV = "CONFLUENCE_NAMESPACE"
REQUIRED_ENV_VARS = ("CONFLUENCE_URL", "CONFLUENCE_TOKEN", CONFLUENCE_NAMESPACE_ENV)
SUPPORTED_ATTACHMENT_EXTENSIONS = {
    ".drawio": "application/vnd.jgraph.mxfile",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
}
DRAWIO_EXTENSION = ".drawio"
MARKDOWN_IMAGE_PATTERN = re.compile(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
HTML_IMAGE_PATTERN = re.compile(r"<img\b[^>]*>", re.IGNORECASE)
HTML_IMAGE_SRC_PATTERN = re.compile(r"\bsrc\s*=\s*(['\"])(.*?)\1", re.IGNORECASE)
HTML_IMAGE_ALT_PATTERN = re.compile(r"\balt\s*=\s*(['\"])(.*?)\1", re.IGNORECASE)
HTML_STYLE_PATTERN = re.compile(r"\bstyle\s*=\s*(['\"])(.*?)\1", re.IGNORECASE | re.DOTALL)
FIGURE_BLOCK_PATTERN = re.compile(r"<figure\b[^>]*>(.*?)</figure>", re.IGNORECASE | re.DOTALL)
FIGCAPTION_PATTERN = re.compile(r"<figcaption\b[^>]*>(.*?)</figcaption>", re.IGNORECASE | re.DOTALL)
FIGURE_STYLE_PATTERN = re.compile(r"""<figure\b[^>]*\bstyle\s*=\s*(['"])(.*?)\1""", re.IGNORECASE | re.DOTALL)
TABLE_PATTERN = re.compile(r"(<table\b[^>]*>)(.*?)(</table>)", re.IGNORECASE | re.DOTALL)
TABLE_BODY_PATTERN = re.compile(r"(<tbody\b[^>]*>)(.*?)(</tbody>)", re.IGNORECASE | re.DOTALL)
TABLE_ROW_PATTERN = re.compile(r"(<tr\b[^>]*>)(.*?)(</tr>)", re.IGNORECASE | re.DOTALL)
TABLE_CELL_PATTERN = re.compile(r"<(td|th)\b[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
TABLE_STYLE_ATTRIBUTE_PATTERN = re.compile(r"""\bstyle\s*=\s*(['"])(.*?)\1""", re.IGNORECASE | re.DOTALL)
TABLE_HEADER_BACKGROUND_PATTERN = re.compile(r"background\s*:\s*#f4f5f7", re.IGNORECASE)
TABLE_HEADER_BACKGROUND = "#deebff"
TABLE_FIRST_COLUMN_BACKGROUND = "#f4f5f7"
TABLE_BOLD_BACKGROUND_PATTERN = re.compile(r"background\s*:\s*(?:orange|#deebff)\b", re.IGNORECASE)
FLEX_DIV_START_PATTERN = re.compile(
    r"<div\b[^>]*style\s*=\s*(['\"])[^'\"]*display\s*:\s*flex[^'\"]*\1[^>]*>",
    re.IGNORECASE,
)
EXPANDABLE_TOC_MARKER = "<!-- HOSTMASTER_EXPANDABLE_TOC -->"
EXPANDABLE_TOC_END_MARKER = "<!-- /HOSTMASTER_EXPANDABLE_TOC -->"
EXPANDABLE_TOC_BLOCK_PATTERN = re.compile(
    rf"{re.escape(EXPANDABLE_TOC_MARKER)}.*?{re.escape(EXPANDABLE_TOC_END_MARKER)}",
    re.DOTALL,
)
EXPANDABLE_TOC_MACRO = """<ac:structured-macro ac:name="expand" ac:schema-version="1">
    <ac:parameter ac:name="title">Table of Contents</ac:parameter>
    <ac:rich-text-body>
        <ac:structured-macro ac:name="toc" ac:schema-version="1">
            <ac:parameter ac:name="minLevel">1</ac:parameter>
            <ac:parameter ac:name="maxLevel">5</ac:parameter>
        </ac:structured-macro>
    </ac:rich-text-body>
</ac:structured-macro>"""


def get_page_by_namespace_and_title(
    namespace: str,
    title: str,
    *,
    client: Confluence | None = None,
    expand: str | None = DEFAULT_CONFLUENCE_EXPAND,
) -> dict[str, Any] | None:
    """Return the first Confluence page matching a space namespace and page title.

    Args:
        namespace: Confluence space namespace/key (e.g., 'FTSNE').
        title: Exact page title to search for.
        client: Confluence client instance (creates one if not provided).
        expand: Confluence API expand parameters for response payload.

    Returns:
        Page metadata dict if found, None if no matching page exists.

    Raises:
        ValueError: If namespace or title is empty or whitespace-only.
    """
    if not namespace.strip():
        raise ValueError("Confluence namespace is required")
    if not title.strip():
        raise ValueError("Confluence page title is required")

    confluence = client or _build_confluence_client()
    try:
        # Newer client releases use "space_key"; older ones accept "space".
        result = confluence.get_page_by_title(space_key=namespace, title=title, expand=expand)
    except TypeError:
        result = confluence.get_page_by_title(space=namespace, title=title, expand=expand)

    # Some client versions return a direct page dict ({"id": ...}), while
    # others return a paginated payload ({"results": [...]}).
    if isinstance(result, dict) and "id" in result:
        return result
    if isinstance(result, dict) and isinstance(result.get("results"), list):
        first = result["results"][0] if result["results"] else None
        return first if isinstance(first, dict) else None
    return None


def publish_markdown_page(
    markdown_path: str | Path,
    *,
    client: Confluence | None = None,
    parent_id: str | None = None,
    minor_edit: bool = True,
) -> dict[str, Any]:
    """Update an existing Confluence page from Markdown, or ask before creating it.

    Converts Markdown to Confluence storage format, uploads media attachments,
    and applies page updates. If the page doesn't exist, returns a request for approval.

    Args:
        markdown_path: Path to the Markdown file to publish.
        client: Confluence client instance (creates one if not provided).
        parent_id: Optional parent page ID for page hierarchy.
        minor_edit: Mark the update as a minor edit (default: True).

    Returns:
        Result dict with keys: action, approval_required, markdown_path, media_references,
        message, page_exists, page_id, title, result.
    """
    confluence = client or _build_confluence_client()
    plan = plan_markdown_page(markdown_path, client=confluence)
    if plan["action"] == "ask_create":
        return {
            "action": "ask_create",
            "approval_required": True,
            "markdown_path": plan["markdown_path"],
            "media_references": plan["media_references"],
            "message": "User approval is required before creating a missing Confluence page.",
            "page_exists": False,
            "page_id": "",
            "title": plan["title"],
            "result": None,
        }

    source_path = Path(markdown_path)
    markdown_text = source_path.read_text(encoding="utf-8")
    body_markdown = remove_first_markdown_h1(markdown_text)
    body_markdown = _sanitize_markdown_placeholders(body_markdown)
    body_markdown = _convert_flex_divs_to_confluence_sections(body_markdown)
    media_markdown, media_references = prepare_markdown_media(body_markdown, source_path)
    page_id = plan["page_id"]

    upload_media_attachments(confluence, page_id, media_references)
    body = markdown_to_confluence_storage(media_markdown, media_references)
    result = confluence.update_page(
        page_id=page_id,
        title=plan["title"],
        body=body,
        parent_id=parent_id,
        representation="storage",
        minor_edit=minor_edit,
        always_update=True,
    )
    return {
        "action": "update",
        "markdown_path": plan["markdown_path"],
        "media_references": media_references,
        "page_exists": True,
        "page_id": page_id,
        "title": plan["title"],
        "result": result,
    }


def plan_markdown_page(
    markdown_path: str | Path,
    *,
    client: Confluence | None = None,
) -> dict[str, Any]:
    """Return the planned Confluence action for a Markdown file.

    Analyzes a Markdown file to determine if the corresponding Confluence page
    exists, and returns the planned action (update or create).

    Args:
        markdown_path: Path to the Markdown file to analyze.
        client: Confluence client instance (creates one if not provided).

    Returns:
        Plan dict with keys: action (update/ask_create), approval_required, markdown_path,
        media_references, page_exists, page_id, title.
    """
    namespace = _get_confluence_namespace()
    source_path = Path(markdown_path)
    markdown_text = source_path.read_text(encoding="utf-8")
    title = extract_markdown_title(markdown_text)
    body_markdown = remove_first_markdown_h1(markdown_text)
    body_markdown = _sanitize_markdown_placeholders(body_markdown)
    body_markdown = _convert_flex_divs_to_confluence_sections(body_markdown)
    _media_markdown, media_references = prepare_markdown_media(body_markdown, source_path)

    confluence = client or _build_confluence_client()
    existing_page = get_page_by_namespace_and_title(
        namespace,
        title,
        client=confluence,
        expand=PAGE_LOOKUP_EXPAND,
    )

    if existing_page is not None:
        return _publish_plan(source_path, title, media_references, "update", str(existing_page["id"]))

    return _publish_plan(source_path, title, media_references, "ask_create", "")


def publish_markdown_pages(
    markdown_paths: list[Path],
    *,
    client: Confluence | None = None,
    publish: bool = False,
) -> list[dict[str, Any]]:
    """Dry-run or publish a batch of Markdown files.

    Args:
        markdown_paths: List of Markdown file paths to process.
        client: Confluence client instance (creates one if not provided).
        publish: If True, apply updates to Confluence; if False, dry-run only.

    Returns:
        List of result dicts (one per file) from publish_markdown_page() or plan_markdown_page().
    """
    confluence = client or _build_confluence_client()
    results = []
    for markdown_path in markdown_paths:
        if publish:
            results.append(publish_markdown_page(markdown_path, client=confluence))
        else:
            results.append(plan_markdown_page(markdown_path, client=confluence))
    return results


def discover_markdown_files(project_root: str | Path) -> list[Path]:
    """Find Markdown files in the project's confluence_docs folder."""
    root = Path(project_root).resolve()
    docs_dir = root / "confluence_docs"
    if docs_dir.is_dir():
        return sorted(docs_dir.glob("*.md"))
    raise FileNotFoundError(f"No confluence_docs directory found under {root}")


def validate_confluence_env() -> None:
    """Require all Confluence environment variables used by the publisher."""
    missing = [env_var for env_var in REQUIRED_ENV_VARS if not (os.getenv(env_var) or "").strip()]
    if missing:
        raise ValueError(f"Missing required Confluence environment variables: {', '.join(missing)}.")


def _publish_plan(
    source_path: Path,
    title: str,
    media_references: list[dict[str, str]],
    action: str,
    page_id: str,
) -> dict[str, Any]:
    """Create a standardized plan result dict for a Markdown publishing operation.

    Args:
        source_path: Path to the Markdown file.
        title: Extracted page title.
        media_references: List of media metadata from prepare_markdown_media().
        action: Planned action ("update" or "ask_create").
        page_id: Confluence page ID if updating, empty string if creating.

    Returns:
        Standardized plan dict for display and execution.
    """
    return {
        "action": action,
        "approval_required": action == "ask_create",
        "markdown_path": str(source_path),
        "media_references": media_references,
        "page_exists": action == "update",
        "page_id": page_id,
        "title": title,
    }


def extract_markdown_title(markdown_text: str) -> str:
    """Extract the Confluence page title from the first Markdown H1.

    Args:
        markdown_text: Full Markdown content.

    Returns:
        Title text from the first H1 heading (stripped of leading/trailing characters).

    Raises:
        ValueError: If no non-empty H1 heading is found.
    """
    for line in markdown_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("# ") and not stripped.startswith("##"):
            title = stripped[2:].strip().strip("#").strip()
            if title:
                return title
    raise ValueError("Markdown file must include a non-empty H1 title")


def remove_first_markdown_h1(markdown_text: str) -> str:
    """Remove the first Markdown H1 so Confluence does not duplicate the page title.

    Args:
        markdown_text: Full Markdown content.

    Returns:
        Markdown with the first H1 heading removed and leading blank lines trimmed.
    """
    lines = markdown_text.splitlines()
    for index, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith("# ") and not stripped.startswith("##"):
            remaining = lines[:index] + lines[index + 1 :]
            while remaining and not remaining[0].strip():
                remaining.pop(0)
            return "\n".join(remaining).lstrip() + ("\n" if remaining else "")
    return markdown_text


def prepare_markdown_media(markdown_text: str, markdown_path: Path) -> tuple[str, list[dict[str, str]]]:
    """Replace supported local Markdown media links with Confluence storage placeholders.

    Scans Markdown for image and media references, resolves them to local files,
    and replaces them with tokens that are later substituted with Confluence macros.

    Args:
        markdown_text: Full Markdown content to scan.
        markdown_path: Path to the Markdown file (used for relative path resolution).

    Returns:
        Tuple of (updated_markdown, media_references) where:
        - updated_markdown: Markdown with media links replaced by tokens
        - media_references: List of dicts with attachment metadata for each media file
    """
    media_references: list[dict[str, str]] = []

    def build_media_token(
        alt_text: str,
        target: str,
        original_markup: str,
        caption_text: str = "",
        image_width: str = "",
        has_top_spacing: bool = False,
    ) -> str:
        if _is_remote_media(target):
            return original_markup

        media_path = _resolve_media_path(target, markdown_path)
        extension = media_path.suffix.lower()
        if extension not in SUPPORTED_ATTACHMENT_EXTENSIONS:
            return original_markup

        token = f"CONFLUENCE_MEDIA_TOKEN_{len(media_references):04d}"
        diagram_height = _drawio_diagram_dimension(media_path, "pageHeight") if extension == DRAWIO_EXTENSION else ""
        diagram_width = _drawio_diagram_dimension(media_path, "pageWidth") if extension == DRAWIO_EXTENSION else ""
        preview_path = _drawio_preview_path(media_path) if extension == DRAWIO_EXTENSION else None
        media_references.append(
            {
                "alt": alt_text,
                "attachment_name": _attachment_name_for_media(media_path),
                "content_type": SUPPORTED_ATTACHMENT_EXTENSIONS[extension],
                "diagram_height": diagram_height,
                "diagram_width": diagram_width,
                "extension": extension,
                "filename": media_path.name,
                "image_width": image_width,
                "has_top_spacing": "true" if has_top_spacing else "",
                "path": str(media_path),
                "preview_path": str(preview_path or ""),
                "token": token,
                "caption": caption_text or alt_text,
                "caption_is_figure": bool(caption_text),
            }
        )
        return token

    def replace_figure_block(match: re.Match[str]) -> str:
        figure_markup = match.group(0)
        figure_body = match.group(1)
        img_match = HTML_IMAGE_PATTERN.search(figure_body)
        if img_match is None:
            return figure_markup

        img_markup = img_match.group(0)
        src_match = HTML_IMAGE_SRC_PATTERN.search(img_markup)
        if src_match is None:
            return figure_markup

        target = src_match.group(2)
        alt_match = HTML_IMAGE_ALT_PATTERN.search(img_markup)
        alt_text = alt_match.group(2) if alt_match else ""
        image_width = _extract_css_dimension(img_markup, "width")
        figure_style_match = HTML_STYLE_PATTERN.search(figure_markup)
        has_explicit_figure_width = bool(
            figure_style_match and re.search(r"(?:^|;)\s*width\s*:", figure_style_match.group(2), re.IGNORECASE)
        )
        if not image_width and has_explicit_figure_width:
            image_width = _extract_css_dimension(figure_markup, "max-width")

        caption_match = FIGCAPTION_PATTERN.search(figure_body)
        caption_text = ""
        if caption_match is not None:
            raw_caption = re.sub(r"<[^>]+>", "", caption_match.group(1))
            caption_text = html.unescape(raw_caption).strip()

        figure_style_match = FIGURE_STYLE_PATTERN.search(figure_markup)
        has_top_spacing = bool(
            figure_style_match
            and re.search(r"margin\s*:\s*(?!0(?:px)?(?:\s|;|$))", figure_style_match.group(2), re.IGNORECASE)
        )

        token = build_media_token(
            alt_text,
            target,
            figure_markup,
            caption_text=caption_text,
            image_width=image_width,
            has_top_spacing=has_top_spacing,
        )
        if token == figure_markup:
            return figure_markup
        return f"\n\n{token}\n\n"

    def replace_markdown_media(match: re.Match[str]) -> str:
        alt_text = match.group(1)
        target = match.group(2)
        return build_media_token(alt_text, target, match.group(0))

    def replace_html_media(match: re.Match[str]) -> str:
        markup = match.group(0)
        src_match = HTML_IMAGE_SRC_PATTERN.search(markup)
        if src_match is None:
            return markup
        target = src_match.group(2)
        alt_match = HTML_IMAGE_ALT_PATTERN.search(markup)
        alt_text = alt_match.group(2) if alt_match else ""
        return build_media_token(alt_text, target, markup, image_width=_extract_css_dimension(markup, "width"))

    updated = FIGURE_BLOCK_PATTERN.sub(replace_figure_block, markdown_text)
    updated = MARKDOWN_IMAGE_PATTERN.sub(replace_markdown_media, updated)
    updated = HTML_IMAGE_PATTERN.sub(replace_html_media, updated)
    return updated, media_references


def upload_media_attachments(
    confluence: Confluence,
    page_id: str,
    media_references: list[dict[str, str]],
) -> None:
    """Attach all local media files to a Confluence page.

    Uploads each media file from media_references and, for draw.io diagrams,
    also uploads the generated PNG preview. Handles attachment replacement conflicts.

    Args:
        confluence: Confluence client instance.
        page_id: Target Confluence page ID.
        media_references: List of media metadata dicts from prepare_markdown_media().

    Raises:
        ValueError: If page_id is empty but media_references is not.
    """
    if not page_id and media_references:
        raise ValueError("Confluence page id is required before uploading media attachments")

    uploaded_names: set[str] = set()

    for media in media_references:
        # The same source image can appear multiple times in the document.
        # Upload once and reuse the same attachment reference in storage macros.
        if media["attachment_name"] in uploaded_names:
            continue
        try:
            confluence.attach_file(
                filename=media["path"],
                name=media["attachment_name"],
                content_type=media["content_type"],
                page_id=page_id,
                comment=_attachment_comment(media),
            )
        except HTTPError as exc:
            if not _should_retry_attachment_via_post(exc):
                raise
            _attach_file_via_post(
                confluence=confluence,
                page_id=page_id,
                filename=media["path"],
                name=media["attachment_name"],
                content_type=media["content_type"],
                comment=_attachment_comment(media),
            )
        uploaded_names.add(media["attachment_name"])
        if media["extension"] == DRAWIO_EXTENSION and media.get("preview_path"):
            preview_path = Path(media["preview_path"])
            if preview_path.is_file():
                try:
                    confluence.attach_file(
                        filename=str(preview_path),
                        name=f"{media['attachment_name']}.png",
                        content_type="image/png",
                        page_id=page_id,
                        comment=f"{media['attachment_name']} exported to image",
                    )
                except HTTPError as exc:
                    if not _should_retry_attachment_via_post(exc):
                        raise
                    _attach_file_via_post(
                        confluence=confluence,
                        page_id=page_id,
                        filename=str(preview_path),
                        name=f"{media['attachment_name']}.png",
                        content_type="image/png",
                        comment=f"{media['attachment_name']} exported to image",
                    )


def _should_retry_attachment_via_post(exc: HTTPError) -> bool:
    """Return whether Confluence rejected the client's PUT upload method or media form."""
    return exc.response is not None and exc.response.status_code in {405, 415}


def _attach_file_via_post(
    *,
    confluence: Confluence,
    page_id: str,
    filename: str,
    name: str,
    content_type: str,
    comment: str,
) -> None:
    """Fallback attachment upload for Confluence instances that reject PUT uploads.

    Uses the Confluence REST API POST method with multipart form data. Handles
    conflicts by updating existing attachments if a file with the same name exists.

    Args:
        confluence: Confluence client instance.
        page_id: Target Confluence page ID.
        filename: Local file path to upload.
        name: Display name for the attachment.
        content_type: MIME type (e.g., 'image/png').
        comment: Comment describing the attachment or update.

    Raises:
        HTTPError: If upload fails for reasons other than name conflicts.
        RuntimeError: If attachment cannot be resolved after conflict.
    """
    path = f"rest/api/content/{page_id}/child/attachment"
    headers = {
        "X-Atlassian-Token": "no-check",
        "Accept": "application/json",
    }
    data = {
        "type": "attachment",
        "fileName": name,
        "contentType": content_type,
        "comment": comment,
        "minorEdit": "true",
    }
    with open(filename, "rb") as infile:
        try:
            _confluence_post_with_retry(
                confluence=confluence,
                path=path,
                data=data,
                headers=headers,
                files={"file": (name, infile, content_type)},
            )
            return
        except HTTPError as exc:
            message = str(exc).lower()
            is_existing_name_conflict = "same file name as an existing attachment" in message
            if exc.response is None or exc.response.status_code != 400 or not is_existing_name_conflict:
                raise

    attachment_id = _get_attachment_id_by_name(confluence=confluence, page_id=page_id, attachment_name=name)
    if not attachment_id:
        raise RuntimeError(f"Failed to upload attachment '{name}' and could not resolve existing attachment id")

    _update_attachment_via_post(
        confluence=confluence,
        page_id=page_id,
        attachment_id=attachment_id,
        filename=filename,
        name=name,
        content_type=content_type,
        comment=comment,
    )


def _get_attachment_id_by_name(*, confluence: Confluence, page_id: str, attachment_name: str) -> str | None:
    """Retrieve the attachment ID for a file already attached to a Confluence page.

    Args:
        confluence: Confluence client instance.
        page_id: Target Confluence page ID.
        attachment_name: Filename of the attachment to look up.

    Returns:
        Attachment ID string if found, None otherwise.
    """
    payload = confluence.get(
        path=f"rest/api/content/{page_id}/child/attachment",
        params={"filename": attachment_name, "expand": "version"},
    )
    if not isinstance(payload, dict):
        return None
    results = payload.get("results")
    if not isinstance(results, list) or not results:
        return None
    first = results[0]
    if not isinstance(first, dict):
        return None
    attachment_id = first.get("id")
    return str(attachment_id) if attachment_id else None


def _update_attachment_via_post(
    *,
    confluence: Confluence,
    page_id: str,
    attachment_id: str,
    filename: str,
    name: str,
    content_type: str,
    comment: str,
) -> None:
    """Update an existing Confluence page attachment with a new file version.

    Args:
        confluence: Confluence client instance.
        page_id: Target Confluence page ID.
        attachment_id: ID of the existing attachment to update.
        filename: Local file path to upload as the new version.
        name: Display name for the attachment.
        content_type: MIME type (e.g., 'image/png').
        comment: Update comment describing the change.
    """
    headers = {
        "X-Atlassian-Token": "no-check",
        "Accept": "application/json",
    }
    data = {
        "comment": comment,
        "minorEdit": "true",
    }
    with open(filename, "rb") as infile:
        _confluence_post_with_retry(
            confluence=confluence,
            path=f"rest/api/content/{page_id}/child/attachment/{attachment_id}/data",
            data=data,
            headers=headers,
            files={"file": (name, infile, content_type)},
        )


def _confluence_post_with_retry(
    *,
    confluence: Confluence,
    path: str,
    data: dict[str, str],
    headers: dict[str, str],
    files: dict[str, tuple[str, Any, str]],
    retries: int = 3,
) -> Any:
    """POST to Confluence with small retries for transient connection resets.

    Implements exponential backoff for RequestsConnectionError (transient failures).
    Does not retry on other HTTP errors.

    Args:
        confluence: Confluence client instance.
        path: Confluence REST API path (relative to base URL).
        data: Form data dict to POST.
        headers: HTTP headers to include.
        files: Files dict with (name, file_obj, content_type) tuples.
        retries: Maximum number of retry attempts (default: 3).

    Returns:
        Confluence API response (parsed JSON or raw response).

    Raises:
        RequestsConnectionError: If all retry attempts fail.
        RuntimeError: If POST fails without capturing an exception.
    """
    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            return confluence.post(path=path, data=data, headers=headers, files=files)
        except RequestsConnectionError as exc:
            last_error = exc
            if attempt == retries:
                break
            time.sleep(0.6 * attempt)
    if last_error is not None:
        raise last_error
    raise RuntimeError("Confluence POST failed without a captured exception")


def markdown_to_confluence_storage(
    markdown_text: str,
    media_references: list[dict[str, str]] | None = None,
) -> str:
    """Render Markdown into Confluence storage-compatible HTML.

    Converts Markdown to HTML using commonmark, normalizes table colors,
    restores Confluence macros, and substitutes media tokens with storage macros.

    Args:
        markdown_text: Markdown content (with media tokens from prepare_markdown_media).
        media_references: List of media metadata dicts (used to render macros).

    Returns:
        Confluence storage XHTML-compatible markup.
    """
    body = MarkdownIt("commonmark", {"html": True}).render(markdown_text)
    body = _normalize_table_colors(body)
    body = EXPANDABLE_TOC_BLOCK_PATTERN.sub(EXPANDABLE_TOC_MACRO, body, count=1)
    body = body.replace(EXPANDABLE_TOC_MARKER, EXPANDABLE_TOC_MACRO, 1)
    for media in media_references or []:
        macro = _render_media_macro(media)
        paragraph_token = f"<p>{media['token']}</p>"
        body = body.replace(paragraph_token, macro)
        body = body.replace(media["token"], macro)
    return _normalize_storage_xhtml(body)


def _normalize_table_colors(body: str) -> str:
    """Apply the standard Hostmaster table colors before publishing to Confluence.

    Args:
        body: HTML body containing table elements.

    Returns:
        HTML with normalized Hostmaster table color scheme applied.
    """
    body = TABLE_HEADER_BACKGROUND_PATTERN.sub(f"background:{TABLE_HEADER_BACKGROUND}", body)

    def style_table(match: re.Match[str]) -> str:
        opening_table, table_content, closing_table = match.groups()
        if "border:0" in opening_table.replace(" ", "").lower():
            return match.group(0)
        return f"{opening_table}{TABLE_BODY_PATTERN.sub(_style_table_body_first_column, table_content)}{closing_table}"

    body = TABLE_PATTERN.sub(style_table, body)
    return _bold_colored_table_cells(body)


def _bold_colored_table_cells(body: str) -> str:
    """Bold table cells that use Hostmaster header or label background colors.

    Args:
        body: HTML body containing table elements.

    Returns:
        HTML with font-weight styling and strong tags applied to colored cells.
    """

    def style_cell(match: re.Match[str]) -> str:
        cell_html = match.group(0)
        opening_end = cell_html.find(">") + 1
        opening_cell = cell_html[:opening_end]
        style_match = TABLE_STYLE_ATTRIBUTE_PATTERN.search(opening_cell)
        if style_match is None or not TABLE_BOLD_BACKGROUND_PATTERN.search(style_match.group(2)):
            return cell_html
        opening_cell = _add_style_to_cell(opening_cell, "font-weight", "600")
        return f"{opening_cell}{_wrap_cell_body_in_strong(cell_html[opening_end:])}"

    return TABLE_CELL_PATTERN.sub(style_cell, body)


def _wrap_cell_body_in_strong(cell_body: str) -> str:
    """Wrap table cell content in strong markup when Confluence ignores font-weight styles.

    Args:
        cell_body: HTML content of a table cell (without opening tag).

    Returns:
        Cell content wrapped in <strong> tags if needed, otherwise unchanged.
    """
    closing_match = re.search(r"</(?:td|th)>\s*$", cell_body, re.IGNORECASE)
    if closing_match is None:
        return cell_body

    inner = cell_body[: closing_match.start()]
    closing_cell = cell_body[closing_match.start() :]
    if not inner.strip() or re.fullmatch(r"\s*<strong\b[^>]*>.*</strong>\s*", inner, re.IGNORECASE | re.DOTALL):
        return cell_body

    return f"<strong>{inner}</strong>{closing_cell}"


def _style_table_body_first_column(match: re.Match[str]) -> str:
    """Style only the logical first column, accounting for rowspans.

    Applies first-column background color to <td> cells, tracking rowspan
    values to skip columns that are occupied by spanning cells.

    Args:
        match: Regex match for a <tbody> element.

    Returns:
        HTML tbody with first-column cells styled.
    """
    opening_body, body_content, closing_body = match.groups()
    rowspans: list[int] = []

    def span_value(opening_cell_tag: str, attribute_name: str) -> int:
        span_match = re.search(rf"\b{attribute_name}\s*=\s*(['\"]?)(\d+)\1", opening_cell_tag, re.IGNORECASE)
        return max(1, int(span_match.group(2))) if span_match else 1

    def style_row(row_match: re.Match[str]) -> str:
        opening_row, row_content, closing_row = row_match.groups()
        column_index = 0
        updated_parts: list[str] = []
        last_end = 0

        for cell_match in TABLE_CELL_PATTERN.finditer(row_content):
            while column_index < len(rowspans) and rowspans[column_index] > 0:
                column_index += 1

            cell_html = cell_match.group(0)
            opening_end = cell_html.find(">") + 1
            opening_cell = cell_html[:opening_end]
            tag_name = cell_match.group(1).lower()
            colspan = span_value(opening_cell, "colspan")
            rowspan = span_value(opening_cell, "rowspan")

            if tag_name == "td" and column_index == 0:
                opening_cell = _add_style_to_cell(opening_cell, "background", TABLE_FIRST_COLUMN_BACKGROUND)
                cell_html = f"{opening_cell}{cell_html[opening_end:]}"

            if rowspan > 1:
                required_columns = column_index + colspan
                if len(rowspans) < required_columns:
                    rowspans.extend([0] * (required_columns - len(rowspans)))
                for spanned_column in range(column_index, required_columns):
                    rowspans[spanned_column] = max(rowspans[spanned_column], rowspan)

            updated_parts.append(row_content[last_end : cell_match.start()])
            updated_parts.append(cell_html)
            last_end = cell_match.end()
            column_index += colspan

        updated_parts.append(row_content[last_end:])
        for index, remaining_rows in enumerate(rowspans):
            if remaining_rows > 0:
                rowspans[index] = remaining_rows - 1
        return f"{opening_row}{''.join(updated_parts)}{closing_row}"

    return f"{opening_body}{TABLE_ROW_PATTERN.sub(style_row, body_content)}{closing_body}"


def _add_style_to_cell(cell_tag: str, property_name: str, value: str) -> str:
    """Add a style declaration to a table cell tag unless one already exists.

    Args:
        cell_tag: HTML opening tag for a <td> or <th> element.
        property_name: CSS property to add (e.g., 'background', 'font-weight').
        value: CSS property value (e.g., '#f4f5f7', '600').

    Returns:
        Cell tag with the new style property added, or unchanged if property already exists.
    """
    style_match = TABLE_STYLE_ATTRIBUTE_PATTERN.search(cell_tag)
    if style_match is None:
        return cell_tag[:-1] + f' style="{property_name}:{value};">'

    style = style_match.group(2)
    property_pattern = re.compile(rf"(?:^|;)\s*{re.escape(property_name)}\s*:", re.IGNORECASE)
    if property_pattern.search(style):
        return cell_tag

    separator = "" if style.rstrip().endswith(";") else ";"
    updated_style = f"{style}{separator}{property_name}:{value};"
    return f"{cell_tag[: style_match.start(2)]}{updated_style}{cell_tag[style_match.end(2) :]}"


def _normalize_storage_xhtml(body: str) -> str:
    """Normalize HTML fragments to be compatible with Confluence storage XHTML.

    Converts HTML void elements to XML self-closing tags and restores Confluence
    namespace prefixes (ac:) from HTML-safe placeholder versions.

    Args:
        body: HTML fragment to normalize.

    Returns:
        XML-compliant XHTML suitable for Confluence storage format.
    """
    # Confluence storage expects XML-style self-closing tags for void elements.
    body = re.sub(r"<br(\s*?)>", r"<br\1 />", body, flags=re.IGNORECASE)
    body = re.sub(r"<hr(\s*?)>", r"<hr\1 />", body, flags=re.IGNORECASE)
    body = _restore_confluence_namespaced_tags(body)
    return body


def _restore_confluence_namespaced_tags(body: str) -> str:
    """Restore ac: namespaced tags from HTML-safe placeholders.

    Converts ac-structured-macro and ac-rich-text-body back from hyphenated
    HTML form to Confluence storage format with colons.

    Args:
        body: HTML with placeholder namespace attributes.

    Returns:
        HTML with Confluence ac: namespaced elements restored.
    """
    body = re.sub(r"<(/?)ac-structured-macro\b", r"<\1ac:structured-macro", body, flags=re.IGNORECASE)
    body = re.sub(r"<(/?)ac-rich-text-body\b", r"<\1ac:rich-text-body", body, flags=re.IGNORECASE)
    body = re.sub(r"\bac-name\s*=", "ac:name=", body, flags=re.IGNORECASE)
    return body


def _sanitize_markdown_placeholders(markdown_text: str) -> str:
    """Replace non-HTML placeholder tokens that break XHTML parsing.

    Converts author placeholder tags like <Screenshot> to Markdown bold text
    so they don't interfere with HTML/XHTML parsing.

    Args:
        markdown_text: Markdown content with placeholder tokens.

    Returns:
        Markdown with placeholders converted to safe Markdown syntax.
    """
    # These placeholders are author notes and not intended to be parsed as tags.
    markdown_text = markdown_text.replace("<Screenshot>", "**[Screenshot Placeholder]**")
    markdown_text = markdown_text.replace("</Screenshot>", "")
    return markdown_text


def _convert_flex_divs_to_confluence_sections(markdown_text: str) -> str:
    """Convert flex-based HTML div groups to Confluence section/column macros.

    Scans for HTML divs with CSS flex display, extracts child elements,
    and renders them as Confluence section/column macros (or table for arrows).

    Args:
        markdown_text: Markdown/HTML content with potential flex divs.

    Returns:
        Content with flex divs converted to Confluence macro markup.
    """
    pos = 0
    output: list[str] = []

    while True:
        match = FLEX_DIV_START_PATTERN.search(markdown_text, pos)
        if match is None:
            output.append(markdown_text[pos:])
            break

        output.append(markdown_text[pos : match.start()])

        block_end = _find_matching_div_end(markdown_text, match.start(), match.end())
        if block_end is None:
            # If the HTML is malformed, keep original text to avoid data loss.
            output.append(markdown_text[match.start() : match.end()])
            pos = match.end()
            continue

        flex_block = markdown_text[match.start() : block_end]
        section_macro = _flex_block_to_section_macro(flex_block)
        output.append(f"\n\n{section_macro}\n\n")
        pos = block_end

    return "".join(output)


def _find_matching_div_end(markdown_text: str, start_idx: int, start_tag_end: int) -> int | None:
    """Find the end index (exclusive) for a div block starting at start_idx.

    Uses regex to track nested div tags and locate the matching closing tag.

    Args:
        markdown_text: Full text content.
        start_idx: Index of the opening <div tag.
        start_tag_end: Index right after the opening > of the div tag.

    Returns:
        Index after the matching </div> tag, or None if no match found.
    """
    depth = 1
    token_pattern = re.compile(r"<div\b[^>]*>|</div>", re.IGNORECASE)

    for token in token_pattern.finditer(markdown_text, start_tag_end):
        text = token.group(0)
        if text.lower().startswith("<div"):
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                return token.end()

    return None


def _flex_block_to_section_macro(flex_block: str) -> str:
    """Convert one <div style='display:flex...'>...</div> block to a section macro.

    Args:
        flex_block: HTML div with flex display containing child elements.

    Returns:
        Confluence ac:structured-macro markup for section/columns, or table for arrows.
    """
    open_tag_end = flex_block.find(">")
    if open_tag_end == -1 or not flex_block.lower().endswith("</div>"):
        return flex_block

    inner = flex_block[open_tag_end + 1 : -6]
    children = _extract_top_level_children(inner)
    if not children:
        children = [inner]

    columns: list[str] = []
    for child in children:
        child_inner = _strip_outer_wrapper(child).strip()
        if not child_inner:
            continue
        columns.append(
            "\n".join(
                [
                    '<ac-structured-macro ac-name="column">',
                    "<ac-rich-text-body>",
                    child_inner,
                    "</ac-rich-text-body>",
                    "</ac-structured-macro>",
                ]
            )
        )

    if not columns:
        return flex_block

    if "right_arrow.png" in flex_block:
        cells = "".join(
            f'<td style="border:0;padding:0 10px;vertical-align:middle;background:#fff;">{column}</td>'
            for column in columns
        )
        return f'<table style="border:0;border-collapse:collapse;margin:0;"><tbody><tr>{cells}</tr></tbody></table>'

    return "\n".join(
        [
            '<ac-structured-macro ac-name="section">',
            "<ac-rich-text-body>",
            *columns,
            "</ac-rich-text-body>",
            "</ac-structured-macro>",
        ]
    )


def _extract_top_level_children(inner_html: str) -> list[str]:
    """Return direct child element blocks from an HTML fragment, preserving order.

    Identifies top-level elements by tracking tag nesting depth using a stack.
    Stops accumulating child content when nesting returns to zero.

    Args:
        inner_html: HTML fragment to parse.

    Returns:
        List of direct child element strings (non-empty, trimmed).
    """
    children: list[str] = []
    token_pattern = re.compile(r"<[^>]+>", re.IGNORECASE)

    stack: list[str] = []
    child_start: int | None = None

    for token in token_pattern.finditer(inner_html):
        token_text = token.group(0).strip()

        if token_text.startswith("<!--"):
            continue

        is_close = token_text.startswith("</")
        is_self_closing = token_text.endswith("/>")

        if is_close:
            tag_name = token_text[2:-1].strip().split()[0].lower() if len(token_text) > 3 else ""
        else:
            tag_name = token_text[1:-1].strip().split()[0].lower() if len(token_text) > 2 else ""

        if not tag_name:
            continue

        if child_start is None and not is_close:
            child_start = token.start()

        if not is_close and not is_self_closing:
            stack.append(tag_name)
        elif is_close:
            if stack and stack[-1] == tag_name:
                stack.pop()
            elif tag_name in stack:
                idx = len(stack) - 1 - stack[::-1].index(tag_name)
                stack = stack[:idx]

        if child_start is not None:
            if is_self_closing and not stack:
                children.append(inner_html[child_start : token.end()])
                child_start = None
            elif is_close and not stack:
                children.append(inner_html[child_start : token.end()])
                child_start = None

    return [child for child in children if child.strip()]


def _strip_outer_wrapper(html_block: str) -> str:
    """Remove one surrounding wrapper tag, returning its inner HTML.

    Extracts content between opening and closing tags, unless the block
    is a <figure> element (which should be preserved).

    Args:
        html_block: HTML block with wrapper tags.

    Returns:
        Inner HTML without outer wrapper, or original block if parsing fails or is <figure>.
    """
    open_tag_end = html_block.find(">")
    if open_tag_end == -1:
        return html_block

    opener = html_block[: open_tag_end + 1]
    match = re.match(r"<\s*([a-zA-Z0-9:_-]+)\b", opener)
    if match is None:
        return html_block

    tag = match.group(1)
    closer = f"</{tag}>"
    if not html_block.lower().endswith(closer.lower()):
        return html_block
    if tag.lower() == "figure":
        return html_block

    return html_block[open_tag_end + 1 : -len(closer)]


def _extract_css_dimension(markup: str, property_name: str) -> str:
    """Extract a CSS pixel dimension value from HTML style attribute.

    Args:
        markup: HTML tag string potentially containing a style attribute.
        property_name: CSS property to extract (e.g., 'width', 'height').

    Returns:
        Pixel value as a string (e.g., '100'), or empty string if not found.
    """
    style_match = HTML_STYLE_PATTERN.search(markup)
    if style_match is None:
        return ""
    dimension_match = re.search(
        rf"(?:^|;)\s*{re.escape(property_name)}\s*:\s*(\d+(?:\.\d+)?)px\s*(?:;|$)",
        style_match.group(2),
        re.IGNORECASE,
    )
    return dimension_match.group(1) if dimension_match else ""


def _render_media_macro(media: dict[str, str]) -> str:
    """Render a Confluence storage macro for an image or draw.io diagram attachment.

    Args:
        media: Media reference dict with attachment metadata (name, type, dimensions, etc.).

    Returns:
        Confluence-compatible storage XML/macro markup for the attachment.
    """
    attachment_name = escape(media["attachment_name"])
    if media["extension"] == DRAWIO_EXTENSION:
        diagram_width = escape(media["diagram_width"] or "850")
        diagram_height = escape(media["diagram_height"] or "600")
        return "\n".join(
            [
                '<ac:structured-macro ac:name="drawio" ac:schema-version="1">',
                '  <ac:parameter ac:name="border">true</ac:parameter>',
                f'  <ac:parameter ac:name="diagramName">{attachment_name}</ac:parameter>',
                '  <ac:parameter ac:name="simpleViewer">false</ac:parameter>',
                '  <ac:parameter ac:name="width" />',
                '  <ac:parameter ac:name="links">auto</ac:parameter>',
                '  <ac:parameter ac:name="tbstyle">top</ac:parameter>',
                '  <ac:parameter ac:name="lbox">true</ac:parameter>',
                f'  <ac:parameter ac:name="diagramWidth">{diagram_width}</ac:parameter>',
                f'  <ac:parameter ac:name="height">{diagram_height}</ac:parameter>',
                '  <ac:parameter ac:name="revision">1</ac:parameter>',
                '  <ac:parameter ac:name="" />',
                "</ac:structured-macro>",
                "",
            ]
        )

    image_width = escape(media.get("image_width", ""))
    alignment_attribute = ' ac:align="center"' if media.get("filename", "").lower() == "right_arrow.png" else ""
    image_open_tag = (
        f'<ac:image{alignment_attribute} ac:width="{image_width}">'
        if image_width
        else f"<ac:image{alignment_attribute}>"
    )
    if media.get("filename", "").lower() != "right_arrow.png":
        border_attribute = ' ac:border="true"'
        image_open_tag = (
            f'<ac:image{border_attribute} ac:width="{image_width}">' if image_width else f"<ac:image{border_attribute}>"
        )

    image_macro = "\n".join(
        [
            image_open_tag,
            f'  <ri:attachment ri:filename="{attachment_name}" />',
            "</ac:image>",
        ]
    )
    if media.get("caption_is_figure") and media.get("caption"):
        caption = escape(media["caption"])
        table_margin = "16px 0 0" if media.get("has_top_spacing") else "0"
        return (
            f'<table style="border:0;border-collapse:collapse;border-spacing:0;margin:{table_margin};'
            'width:fit-content;background:#fff;">\n'
            "<tbody>\n"
            '<tr><td style="border:0;padding:0;text-align:center;background:#fff;">\n'
            f"{image_macro}\n"
            "</td></tr>\n"
            '<tr><td style="border:0;padding:2px 0 0;text-align:center;font-size:13px;'
            f'font-style:italic;color:#6b778c;background:#fff;">{caption}</td></tr>\n'
            "</tbody>\n"
            "</table>\n"
        )
    return f"{image_macro}\n"


def _get_confluence_namespace() -> str:
    """Retrieve the target Confluence space namespace from environment configuration.

    Returns:
        Confluence space namespace/key (e.g., 'FTSNE').

    Raises:
        ValueError: If CONFLUENCE_NAMESPACE environment variable is not set.
    """
    namespace = (os.getenv(CONFLUENCE_NAMESPACE_ENV) or "").strip()
    if not namespace:
        raise ValueError(f"{CONFLUENCE_NAMESPACE_ENV} does not exist")
    return namespace


def _is_remote_media(target: str) -> bool:
    """Check whether a media URL points to a remote HTTP(S) resource.

    Args:
        target: URL or file path to check.

    Returns:
        True if target uses http:// or https://, False otherwise.
    """
    return target.startswith(("http://", "https://"))


def _resolve_media_path(target: str, markdown_path: Path) -> Path:
    """Resolve a media file path relative to a Markdown document location.

    Args:
        target: Relative or absolute path to the media file.
        markdown_path: Path to the Markdown file referencing the media.

    Returns:
        Resolved absolute Path object to the media file.

    Raises:
        FileNotFoundError: If the media file cannot be located.
    """
    target_path = Path(target)
    candidates = []
    if target_path.is_absolute():
        candidates.append(target_path)
    else:
        candidates.append(markdown_path.parent / target_path)
        candidates.append(Path.cwd() / target_path)

    for candidate in candidates:
        resolved = candidate.resolve()
        if resolved.is_file():
            return resolved

    raise FileNotFoundError(f"Media file '{target}' referenced by '{markdown_path}' was not found")


def _attachment_name_for_media(media_path: Path) -> str:
    """Derive the Confluence attachment name from a media file path.

    Args:
        media_path: Local file path of the media to be attached.

    Returns:
        Attachment name (filename for images, stem for draw.io files).
    """
    if media_path.suffix.lower() == DRAWIO_EXTENSION:
        return media_path.stem
    return media_path.name


def _attachment_comment(media: dict[str, str]) -> str:
    """Generate a comment string for an attachment based on its type.

    Args:
        media: Media reference dict with extension and type information.

    Returns:
        Descriptive comment for the attachment upload.
    """
    if media["extension"] == DRAWIO_EXTENSION:
        return "draw.io diagram"
    return "Uploaded by SWIMv2 Confluence document publisher."


def _drawio_diagram_dimension(media_path: Path, attribute: str) -> str:
    """Extract a draw.io diagram dimension from its mxGraphModel metadata.

    Args:
        media_path: Path to the .drawio XML file.
        attribute: Dimension attribute name (e.g., 'pageWidth', 'pageHeight').

    Returns:
        Dimension value as string, or empty string if not found or parse fails.
    """
    try:
        root = parse(media_path).getroot()
        graph_model = root.find(".//mxGraphModel")
    except ParseError:
        return ""
    if graph_model is None:
        return ""
    return graph_model.attrib.get(attribute, "")


def _drawio_preview_path(media_path: Path) -> Path | None:
    """Locate or generate a PNG preview image for a draw.io diagram.

    Checks for existing .drawio.png files, embedded previews, or generates a preview
    from an accompanying .drawio.json specification if available.

    Args:
        media_path: Path to the .drawio file.

    Returns:
        Path to a PNG preview file if found or generated, None otherwise.
    """
    existing_preview = media_path.with_suffix(".png")
    if existing_preview.is_file():
        return existing_preview

    embedded_preview = media_path.with_suffix(f"{media_path.suffix}.png")
    if embedded_preview.is_file():
        return embedded_preview

    json_spec = media_path.with_suffix(f"{media_path.suffix}.json")
    if not json_spec.is_file():
        return None

    output_path = Path(tempfile.gettempdir()) / f"{media_path.stem}.png"
    _render_drawio_json_preview(json_spec, output_path)
    return output_path if output_path.is_file() else None


def _render_drawio_json_preview(json_spec: Path, output_path: Path) -> None:
    """Generate a PNG preview from a draw.io JSON specification file.

    Renders diagram nodes and edges with styling colors into a PNG using Cairo.
    Applies node palette colors (important, info, neutral, success, warning).

    Args:
        json_spec: Path to the .drawio.json specification file.
        output_path: Where to save the rendered PNG output.
    """
    spec = json.loads(json_spec.read_text(encoding="utf-8"))
    page = spec["pages"][0]
    width = int(page.get("pageWidth") or 1800)
    height = int(page.get("pageHeight") or 1100)
    surface = cairo.ImageSurface(cairo.FORMAT_RGB24, width, height)
    context = cairo.Context(surface)
    context.set_source_rgb(1, 1, 1)
    context.paint()
    context.select_font_face("sans-serif")
    context.set_font_size(10)
    nodes = {node["id"]: node for node in page.get("nodes", [])}

    for edge in page.get("edges", []):
        source = nodes.get(edge.get("source"))
        target = nodes.get(edge.get("target"))
        if not source or not target:
            continue
        source_point = (source["x"] + source["width"], source["y"] + source["height"] / 2)
        target_point = (target["x"], target["y"] + target["height"] / 2)
        _set_preview_color(context, "#666666")
        context.set_line_width(2)
        context.move_to(*source_point)
        context.line_to(*target_point)
        context.stroke()
        label = edge.get("label")
        if label:
            midpoint = ((source_point[0] + target_point[0]) / 2, (source_point[1] + target_point[1]) / 2)
            _draw_preview_text(context, midpoint, label, "#333333")

    for node in page.get("nodes", []):
        fill, outline = _preview_node_colors(node)
        if node.get("kind") != "text":
            left, top = node["x"], node["y"]
            right, bottom = left + node["width"], top + node["height"]
            radius = min(12, node["width"] / 2, node["height"] / 2)
            context.new_sub_path()
            context.arc(right - radius, top + radius, radius, -math.pi / 2, 0)
            context.arc(right - radius, bottom - radius, radius, 0, math.pi / 2)
            context.arc(left + radius, bottom - radius, radius, math.pi / 2, math.pi)
            context.arc(left + radius, top + radius, radius, math.pi, 3 * math.pi / 2)
            context.close_path()
            _set_preview_color(context, fill)
            context.fill_preserve()
            _set_preview_color(context, outline)
            context.set_line_width(3)
            context.stroke()
        _draw_preview_text(
            context,
            (node["x"] + node["width"] / 2, node["y"] + node["height"] / 2),
            node.get("label", ""),
            "#111111",
        )

    surface.write_to_png(str(output_path))


def _set_preview_color(context: cairo.Context, color: str) -> None:
    context.set_source_rgb(*(int(color[offset : offset + 2], 16) / 255 for offset in (1, 3, 5)))


def _draw_preview_text(context: cairo.Context, center: tuple[float, float], text: str, color: str) -> None:
    lines = text.split("\n")
    ascent, descent, line_height, _, _ = context.font_extents()
    baseline = center[1] - (len(lines) - 1) * line_height / 2 + (ascent - descent) / 2
    _set_preview_color(context, color)
    for index, line in enumerate(lines):
        x_bearing, _, width, _, _, _ = context.text_extents(line)
        context.move_to(center[0] - width / 2 - x_bearing, baseline + index * line_height)
        context.show_text(line)


def _preview_node_colors(node: dict[str, Any]) -> tuple[str, str]:
    """Determine the fill and outline colors for a draw.io preview node.

    Args:
        node: Draw.io node specification dict with optional 'palette' key.

    Returns:
        Tuple of (fill_color, outline_color) as hex strings (default: neutral gray).
    """
    palette = {
        "important": ("#fff2cc", "#d6b656"),
        "info": ("#dae8fc", "#6c8ebf"),
        "neutral": ("#f5f5f5", "#666666"),
        "success": ("#d5e8d4", "#82b366"),
        "warning": ("#f8cecc", "#b85450"),
    }
    return palette.get(node.get("palette", "neutral"), palette["neutral"])


def _build_confluence_client() -> Confluence:
    """Instantiate an authenticated Confluence API client.

    Returns:
        Configured Confluence client for API operations.

    Raises:
        ValueError: If required Confluence environment variables are missing.
    """
    validate_confluence_env()
    confluence_url = (os.getenv("CONFLUENCE_URL") or "").strip()
    confluence_token = (os.getenv("CONFLUENCE_TOKEN") or "").strip()

    return Confluence(url=confluence_url, token=confluence_token)


def _planned_attachments(media_references: list[dict[str, str]]) -> list[str]:
    """Format media references into user-readable attachment description strings.

    Args:
        media_references: List of media metadata dicts from prepare_markdown_media().

    Returns:
        List of formatted strings like 'diagram.drawio (application/vnd.jgraph.mxfile)'.
    """
    attachments = []
    for media in media_references:
        attachments.append(f"{media['attachment_name']} ({media['content_type']})")
        if media["extension"] == DRAWIO_EXTENSION and media.get("preview_path"):
            attachments.append(f"{media['attachment_name']}.png (image/png)")
    return attachments


def _print_results(results: list[dict[str, Any]], *, publish: bool) -> None:
    """Format and print the results of a batch publish operation to stdout.

    Args:
        results: List of result dicts from publish_markdown_pages().
        publish: True if actual publish was performed, False for dry-run.
    """
    mode = "publish" if publish else "dry-run"
    print(f"Confluence Markdown {mode} results:")
    for result in results:
        print(f"- markdown: {result['markdown_path']}")
        print(f"  title: {result['title']}")
        print(f"  page_exists: {str(result.get('page_exists', bool(result.get('page_id')))).lower()}")
        print(f"  action: {result['action']}")
        if result.get("approval_required"):
            print("  approval_required: create_page")
            message = result.get("message")
            if message:
                print(f"  message: {message}")
        attachments = _planned_attachments(result.get("media_references", []))
        if attachments:
            print("  media:")
            for attachment in attachments:
                print(f"    - {attachment}")
        else:
            print("  media: []")


def _parse_args(argv: list[str]) -> argparse.Namespace:
    """Parse command-line arguments for the publish script.

    Args:
        argv: List of command-line argument strings (excluding program name).

    Returns:
        Parsed arguments namespace with attributes: markdown_file, project_root, publish.
    """
    parser = argparse.ArgumentParser(description="Publish Markdown docs to existing Confluence pages.")
    parser.add_argument(
        "--project-root",
        default=None,
        help="Project root containing confluence_docs/. Defaults to cwd.",
    )
    parser.add_argument("--file", dest="markdown_file", help="Publish one Markdown file instead of a batch.")
    parser.add_argument("--publish", action="store_true", help="Apply updates. Defaults to dry run.")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Main entry point for the Confluence Markdown publisher.

    Coordinates environment validation, file discovery, publishing, and result reporting.

    Args:
        argv: Command-line arguments (defaults to sys.argv[1:] if not provided).

    Returns:
        Exit code: 0 on success, 1 on error.
    """
    # Load environment variables from .env file in repository root
    env_file = Path(__file__).resolve().parents[4] / ".env"
    if env_file.is_file():
        load_dotenv(env_file)

    args = _parse_args(argv or sys.argv[1:])
    try:
        validate_confluence_env()
        if args.markdown_file:
            markdown_paths = [Path(args.markdown_file).resolve()]
        else:
            markdown_paths = discover_markdown_files(args.project_root or Path.cwd())
        results = publish_markdown_pages(markdown_paths, publish=args.publish)
        _print_results(results, publish=args.publish)
    except (FileNotFoundError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
