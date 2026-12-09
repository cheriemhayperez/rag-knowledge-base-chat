import { expect, test } from "@playwright/test";
import {
  ChatHistoryError,
  MAX_HISTORY_CHARS,
  MAX_HISTORY_MESSAGES,
  boundHistoryMessages,
  parseAndBoundMessages,
  type ChatHistoryMessage,
} from "../../src/services/chatHistory.js";

function msg(
  role: ChatHistoryMessage["role"],
  content: string,
): ChatHistoryMessage {
  return { role, content };
}

test.describe("chatHistory", () => {
  test("H01 returns empty array for undefined or null messages", () => {
    expect(parseAndBoundMessages(undefined)).toEqual([]);
    expect(parseAndBoundMessages(null)).toEqual([]);
  });

  test("H02 returns empty array for an empty messages array", () => {
    expect(parseAndBoundMessages([])).toEqual([]);
  });

  test("H03 rejects invalid messages shapes and roles", () => {
    expect(() => parseAndBoundMessages("nope")).toThrow(ChatHistoryError);
    expect(() => parseAndBoundMessages("nope")).toThrow(/must be an array/i);

    expect(() => parseAndBoundMessages([{ role: "system", content: "x" }])).toThrow(
      /role must be "user" or "assistant"/i,
    );

    expect(() => parseAndBoundMessages([null])).toThrow(/objects with role and content/i);
    expect(() => parseAndBoundMessages([42])).toThrow(/objects with role and content/i);

    expect(() =>
      parseAndBoundMessages([{ role: "user", content: 12 }]),
    ).toThrow(/content must be a string/i);

    expect(() =>
      parseAndBoundMessages([{ role: "user", content: "   " }]),
    ).toThrow(/non-empty string/i);
  });

  test("H04 keeps only the newest 6 messages when more are provided", () => {
    const input = [
      msg("user", "m1"),
      msg("assistant", "m2"),
      msg("user", "m3"),
      msg("assistant", "m4"),
      msg("user", "m5"),
      msg("assistant", "m6"),
      msg("user", "m7"),
    ];
    expect(input).toHaveLength(MAX_HISTORY_MESSAGES + 1);

    const bounded = parseAndBoundMessages(input);
    expect(bounded).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(bounded.map((entry) => entry.content)).toEqual([
      "m2",
      "m3",
      "m4",
      "m5",
      "m6",
      "m7",
    ]);
  });

  test("H05 drops oldest messages first when the character budget is exceeded", () => {
    const chunk = "a".repeat(1500);
    const input = [
      msg("user", `${chunk}-oldest`),
      msg("assistant", chunk),
      msg("user", chunk),
      msg("assistant", "newest"),
    ];
    // Oldest + two chunks + newest exceeds 4000; newest must survive.
    const bounded = boundHistoryMessages(input);
    expect(bounded.map((entry) => entry.content)).toEqual([
      chunk,
      chunk,
      "newest",
    ]);
    const total = bounded.reduce((sum, entry) => sum + entry.content.length, 0);
    expect(total).toBe(3006);
    expect(total).toBeLessThanOrEqual(MAX_HISTORY_CHARS);
    expect(bounded.some((entry) => entry.content.endsWith("-oldest"))).toBe(
      false,
    );
  });

  test("H06 leaves exactly 6 short messages unchanged", () => {
    const input = [
      msg("user", "a"),
      msg("assistant", "b"),
      msg("user", "c"),
      msg("assistant", "d"),
      msg("user", "e"),
      msg("assistant", "f"),
    ];
    expect(input).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(parseAndBoundMessages(input)).toEqual(input);
  });

  test("H07 keeps a single newest message even when it exceeds 4000 characters", () => {
    const oversized = "x".repeat(MAX_HISTORY_CHARS + 250);
    const input = [msg("user", "old"), msg("assistant", oversized)];
    const bounded = boundHistoryMessages(input);
    expect(bounded).toHaveLength(1);
    expect(bounded[0]?.content).toBe(oversized);
    expect(bounded[0]?.content.length).toBeGreaterThan(MAX_HISTORY_CHARS);
  });

  test("H08 trims content but keeps non-empty values", () => {
    const bounded = parseAndBoundMessages([
      { role: "user", content: "  hello world  " },
      { role: "assistant", content: "\nanswer\n" },
    ]);
    expect(bounded).toEqual([
      { role: "user", content: "hello world" },
      { role: "assistant", content: "answer" },
    ]);
  });
});
