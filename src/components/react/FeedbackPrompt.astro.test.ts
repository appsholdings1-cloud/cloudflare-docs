// @vitest-environment happy-dom
import { act, createElement, useImperativeHandle } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import FeedbackPrompt from "./FeedbackPrompt";

const turnstile = vi.hoisted(() => ({
	solve: () => {},
	reset: vi.fn(),
}));

vi.mock("@marsidev/react-turnstile", () => ({
	Turnstile: ({
		ref,
		onSuccess,
	}: {
		ref?: React.Ref<unknown>;
		onSuccess: () => void;
	}) => {
		turnstile.solve = onSuccess;
		useImperativeHandle(ref, () => ({ reset: turnstile.reset }));
		return null;
	},
}));

const fetchMock = vi.fn<typeof fetch>();
let root: Root;

const button = (label: string) =>
	[...document.querySelectorAll("button")].find(
		(el) => el.textContent === label,
	)!;
const textarea = () => document.querySelector("textarea")!;
const click = (el: HTMLElement) => act(async () => el.click());

beforeEach(async () => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal("fetch", fetchMock);
	vi.spyOn(console, "log").mockImplementation(() => {});

	document.body.innerHTML = "<div></div>";
	root = createRoot(document.querySelector("div")!);
	await act(async () => root.render(createElement(FeedbackPrompt)));
	await click(button("No"));
	await click(document.querySelector<HTMLElement>("input[type=radio]")!);
	textarea().value = "The example is wrong";
	await act(async () => turnstile.solve());
});

afterEach(async () => {
	await act(async () => root.unmount());
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	fetchMock.mockReset();
	turnstile.reset.mockReset();
});

test("thanks the reader only once the request has succeeded", async () => {
	let respond!: (response: Response) => void;
	fetchMock.mockReturnValue(new Promise((resolve) => (respond = resolve)));

	await click(button("Submit"));
	expect(document.body.textContent).not.toContain("Thank you");
	expect(button("Submit").disabled).toBe(true);

	await act(async () => respond(new Response()));
	expect(document.body.textContent).toContain("Thank you for your feedback!");
	expect(fetchMock).toHaveBeenCalledTimes(1);
});

test.each([
	["is rejected", () => Promise.resolve(new Response(null, { status: 403 }))],
	["cannot be read", () => Promise.reject(new TypeError("Failed to fetch"))],
])("keeps the text and allows a retry when it %s", async (_, respond) => {
	fetchMock.mockImplementationOnce(respond);

	await click(button("Submit"));
	expect(document.querySelector("[role=alert]")).not.toBeNull();
	expect(document.body.textContent).not.toContain("Thank you");
	expect(textarea().value).toBe("The example is wrong");

	// The used token is discarded and a retry waits for a new one.
	expect(turnstile.reset).toHaveBeenCalledTimes(1);
	expect(button("Submit").disabled).toBe(true);
	await act(async () => turnstile.solve());

	fetchMock.mockResolvedValueOnce(new Response());
	await click(button("Submit"));
	const body = fetchMock.mock.lastCall![1]!.body as FormData;
	expect(body.get("info")).toBe("The example is wrong");
	expect(body.get("reason")).toBe("hard-to-understand");
	expect(document.body.textContent).toContain("Thank you for your feedback!");
});
