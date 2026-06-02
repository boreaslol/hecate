import type { RouterMessage } from "../types/router.js";

const MAX_TEXT_LENGTH = 6000;

export function extractLatestUserText(messages: RouterMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message?.role !== "user") continue;
    return normalizeContentToText(message.content).slice(0, MAX_TEXT_LENGTH);
  }
  return "";
}

export function normalizeContentToText(content: RouterMessage["content"]): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "type" in item && item.type === "text" && "text" in item) {
          return typeof item.text === "string" ? item.text : "";
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  if (content && typeof content === "object") {
    if ("text" in content && typeof content.text === "string") return content.text;
    if ("content" in content && typeof content.content === "string") return content.content;
  }
  return "";
}

