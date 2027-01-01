// @vitest-environment happy-dom
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Tabs } from "./Tabs";

const OPTIONS = ["one", "two", "three", "four"].map((id) => ({
	id,
	label: id,
}));

function Harness() {
	const [active, setActive] = useState<string>("one");
	return createElement(Tabs, {
		options: OPTIONS,
		active,
		onChange: setActive,
		disabled: (id: string) => id === "two",
	});
}

describe("diagram Tabs keyboard support", () => {
	let container: HTMLElement;
	let root: Root;

	const press = (key: string, init: KeyboardEventInit = {}) =>
		act(async () => {
			document.activeElement?.dispatchEvent(
				new KeyboardEvent("keydown", { key, bubbles: true, ...init }),
			);
		});
	const selected = () =>
		container.querySelector('[role="tab"][aria-selected="true"]');

	beforeEach(async () => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		container = document.body.appendChild(document.createElement("div"));
		root = createRoot(container);
		await act(async () => root.render(createElement(Harness)));
		container.querySelector<HTMLElement>('[role="tab"]')?.focus();
	});

	afterEach(async () => {
		await act(async () => root.unmount());
		container.remove();
		vi.unstubAllGlobals();
	});

	test.each([
		[["ArrowRight"], "three"],
		[["ArrowLeft"], "four"],
		[["End"], "four"],
		[["End", "ArrowRight"], "one"],
		[["End", "Home"], "one"],
	])("%j selects and focuses %s", async (keys, expected) => {
		for (const key of keys) await press(key);
		expect(selected()?.textContent).toBe(expected);
		expect(document.activeElement).toBe(selected());
	});

	test("leaves browser shortcuts alone", async () => {
		await press("ArrowRight", { altKey: true });
		expect(selected()?.textContent).toBe("one");
	});
});
