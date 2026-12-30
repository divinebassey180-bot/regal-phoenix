export type ParsedVideo = {
  kind: "youtube" | "vimeo" | "direct" | "unknown";
  embedUrl: string | null;
};

const DIRECT_VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;

export function parseVideoUrl(rawUrl: string): ParsedVideo {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { kind: "unknown", embedUrl: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: "unknown", embedUrl: null };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { kind: "unknown", embedUrl: null };
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

  // YouTube: watch?v=, youtu.be/<id>, youtube.com/shorts/<id>, youtube.com/embed/<id>
  if (host === "youtube.com" || host === "m.youtube.com") {
    const vParam = parsed.searchParams.get("v");
    if (vParam && /^[a-zA-Z0-9_-]{6,}$/.test(vParam)) {
      return {
        kind: "youtube",
        embedUrl: `https://www.youtube.com/embed/${vParam}`,
      };
    }
    const shortsMatch = parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,})/);
    if (shortsMatch) {
      return {
        kind: "youtube",
        embedUrl: `https://www.youtube.com/embed/${shortsMatch[1]}`,
      };
    }
    const embedMatch = parsed.pathname.match(/^\/embed\/([a-zA-Z0-9_-]{6,})/);
    if (embedMatch) {
      return {
        kind: "youtube",
        embedUrl: `https://www.youtube.com/embed/${embedMatch[1]}`,
      };
    }
  }

  if (host === "youtu.be") {
    const id = parsed.pathname.replace(/^\//, "").split("/")[0];
    if (id && /^[a-zA-Z0-9_-]{6,}$/.test(id)) {
      return {
        kind: "youtube",
        embedUrl: `https://www.youtube.com/embed/${id}`,
      };
    }
  }

  // Vimeo: vimeo.com/<id> or player.vimeo.com/video/<id>
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const match = parsed.pathname.match(/(?:\/video)?\/(\d+)/);
    if (match) {
      return {
        kind: "vimeo",
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
      };
    }
  }

  // Direct video file
  if (DIRECT_VIDEO_EXTENSIONS.test(parsed.pathname + parsed.search)) {
    return {
      kind: "direct",
      embedUrl: parsed.toString(),
    };
  }

  return { kind: "unknown", embedUrl: null };
}
