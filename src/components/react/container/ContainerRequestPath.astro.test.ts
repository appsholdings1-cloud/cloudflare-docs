// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { ContainerRequestPath } from "./ContainerRequestPath";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

test("a request boots its container under reduced motion", async () => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	// happy-dom never reports intersections, so the diagram would stay off-screen.
	vi.stubGlobal(
		"IntersectionObserver",
		class {
			constructor(
				private callback: (entries: { isIntersecting: boolean }[]) => void,
			) {}
			observe() {
				this.callback([{ isIntersecting: true }]);
			}
			disconnect() {}
		},
	);
	const matchMedia = window.matchMedia.bind(window);
	vi.spyOn(window, "matchMedia").mockImplementation((query) => {
		const list = matchMedia(query);
		if (query.includes("prefers-reduced-motion"))
			Object.defineProperty(list, "matches", { value: true });
		return list;
	});
	const container = document.body.appendChild(document.createElement("div"));
	const root = createRoot(container);
	await act(async () => root.render(createElement(ContainerRequestPath)));

	const button = () =>
		container.querySelector<HTMLElement>('[aria-label*="instance A"]');
	expect(button()?.getAttribute("aria-label")).toContain("cold start");
	await act(async () => button()?.click());

	await vi.waitFor(async () => {
		await act(async () => {});
		expect(button()?.getAttribute("aria-label")).toContain("already running");
	});
	await act(async () => root.unmount());
	container.remove();
});
