import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { buildTasteProfile, tasteShareText } from "@/features/ratings/taste";
import { TasteCard } from "./TasteCard";

const profile = buildTasteProfile(["one", "two", "three"].map((rapperId) => ({
  rapperId, name: "Private " + rapperId, ratings: { flow: 5, lyrics: 4, voice: 3, technique: 3, melody: 3, stage: 3 },
})));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows progress without sharing before there are three distinct votes", () => {
  render(<TasteCard profile={{ count: 2, dimensions: [] }} currentId="x y" />);
  expect(screen.getByText(/再评 1 位/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "分享我的口味" })).toBeNull();
  expect(screen.getByRole("link", { name: "评下一位" })).toHaveAttribute("href", "/?from=x%20y");
  expect(screen.getByRole("link", { name: "个人中心" })).toHaveAttribute("href", "/favorites");
});

it("shares aggregates only, on explicit request, and does not copy after cancellation", async () => {
  const user = userEvent.setup();
  const share = vi.fn().mockRejectedValue(new DOMException("cancel", "AbortError"));
  const writeText = vi.fn();
  vi.stubGlobal("navigator", { share, clipboard: { writeText } });
  render(<TasteCard profile={profile} />);
  expect(share).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "分享我的口味" }));
  expect(share).toHaveBeenCalledWith({ text: tasteShareText(profile) });
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("falls back to copying and then a selectable summary when clipboard access is denied", async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("blocked"));
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<TasteCard profile={profile} />);
  const share = screen.getByRole("button", { name: "分享我的口味" });
  await user.click(share);
  expect(writeText).toHaveBeenCalledWith(tasteShareText(profile));
  expect(screen.getByText(/已复制/)).toBeInTheDocument();
  await user.click(share);
  expect(screen.getByRole("textbox")).toHaveValue(tasteShareText(profile));
});
