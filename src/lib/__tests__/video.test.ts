import { describe, expect, it } from "@/test-utils/test-runner";
import { parseVideoUrl } from "../video";

describe("parseVideoUrl", () => {
  it("parses standard YouTube watch URLs", () => {
    expect(parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual(
      {
        kind: "youtube",
        embedUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      }
    );
  });

  it("parses short youtu.be and shorts URLs", () => {
    expect(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ?t=12")).toEqual({
      kind: "youtube",
      embedUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
    });
    expect(
      parseVideoUrl("https://www.youtube.com/shorts/abcDEF12345")
    ).toEqual({
      kind: "youtube",
      embedUrl: "https://www.youtube.com/embed/abcDEF12345",
    });
  });

  it("parses Vimeo URLs", () => {
    expect(parseVideoUrl("https://vimeo.com/123456789")).toEqual({
      kind: "vimeo",
      embedUrl: "https://player.vimeo.com/video/123456789",
    });
  });

  it("parses direct MP4/WebM/MOV video URLs", () => {
    expect(
      parseVideoUrl("https://cdn.example.com/demos/gen-gpt-demo.mp4?v=1")
    ).toEqual({
      kind: "direct",
      embedUrl: "https://cdn.example.com/demos/gen-gpt-demo.mp4?v=1",
    });
  });

  it("rejects unsafe or invalid URLs gracefully", () => {
    expect(parseVideoUrl("javascript:alert(1)")).toEqual({
      kind: "unknown",
      embedUrl: null,
    });
    expect(parseVideoUrl("not-a-url")).toEqual({
      kind: "unknown",
      embedUrl: null,
    });
  });
});
