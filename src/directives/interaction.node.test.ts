import { beforeEach, describe, expect, test, vi } from "vitest";
import interactionDirective from "./interaction";

const flush = () => new Promise((resolve) => setTimeout(resolve));

function setup() {
	document.body.innerHTML = `<div ssr><button>Yes</button><button>No</button></div>`;
	const island = document.querySelector<HTMLElement>("div")!;
	const [yes, no] = island.querySelectorAll("button");
	const onYes = vi.fn();
	const onNo = vi.fn();

	// Mirrors astro-island: `ssr` goes away once the component has hydrated.
	const hydrate = vi.fn(async () => {
		yes.addEventListener("click", onYes);
		no.addEventListener("click", onNo);
		island.removeAttribute("ssr");
	});
	const load = vi.fn(async (): Promise<() => Promise<void>> => hydrate);

	interactionDirective(load, { name: "interaction", value: "" }, island);
	return { island, yes, no, onYes, onNo, load };
}

describe("client:interaction", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});

	test("loads nothing until the reader interacts", async () => {
		const { load } = setup();
		await flush();
		expect(load).not.toHaveBeenCalled();
	});

	test.each(["pointerenter", "focusin"])(
		"hydrates once on %s without clicking anything",
		async (type) => {
			const { island, yes, onYes, load } = setup();
			island.dispatchEvent(new Event(type));
			island.dispatchEvent(new Event(type));
			await flush();
			island.dispatchEvent(new Event(type));

			expect(load).toHaveBeenCalledTimes(1);
			expect(onYes).not.toHaveBeenCalled();

			yes.click();
			expect(onYes).toHaveBeenCalledTimes(1);
		},
	);

	test("replays the latest early click, without repeating it to the page", async () => {
		const { yes, no, onYes, onNo, load } = setup();
		const onDocumentClick = vi.fn();
		document.addEventListener("click", onDocumentClick);

		yes.click();
		no.click();
		await flush();

		expect(load).toHaveBeenCalledTimes(1);
		expect(onYes).not.toHaveBeenCalled();
		expect(onNo).toHaveBeenCalledTimes(1);
		expect(onDocumentClick).toHaveBeenCalledTimes(2);

		no.click();
		expect(onDocumentClick).toHaveBeenCalledTimes(3);
		document.removeEventListener("click", onDocumentClick);
	});

	test("tries again on the next interaction after a failed load", async () => {
		const { yes, onYes, load } = setup();
		// Astro resolves with a no-op when the import fails.
		load.mockResolvedValueOnce(async () => {});

		yes.click();
		await flush();
		expect(onYes).not.toHaveBeenCalled();

		yes.click();
		await flush();
		expect(load).toHaveBeenCalledTimes(2);
		expect(onYes).toHaveBeenCalledTimes(1);
	});
});
