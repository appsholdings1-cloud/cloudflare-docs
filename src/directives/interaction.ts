import type { ClientDirective } from "astro";

const LOAD_EVENTS = ["pointerenter", "focusin", "click"] as const;

/**
 * `client:interaction` leaves an island as server-rendered HTML until the
 * reader hovers, focuses, touches or clicks it. Registered in astro.config.ts.
 *
 * A click that arrives before the island is interactive is replayed afterwards.
 * If loading fails, the listeners stay so the next interaction tries again.
 */
const interactionDirective: ClientDirective = (load, _options, el) => {
	let loading = false;
	let clicked: Element | undefined;

	async function hydrateIsland() {
		loading = true;
		try {
			const hydrate = await load();
			await hydrate();
		} finally {
			loading = false;
		}

		const target = clicked;
		clicked = undefined;

		// Astro reports a failed import as an event rather than a rejection, and
		// only removes `ssr` once the island has hydrated.
		if (el.hasAttribute("ssr")) return;

		for (const type of LOAD_EVENTS) el.removeEventListener(type, onInteraction);

		if (target && el.contains(target)) {
			// Listeners above the island already saw the original click.
			el.addEventListener("click", (event) => event.stopPropagation(), {
				once: true,
			});
			target.dispatchEvent(
				new MouseEvent("click", { bubbles: true, cancelable: true }),
			);
		}
	}

	function onInteraction(event: Event) {
		if (event.type === "click" && event.target instanceof Element) {
			clicked = event.target;
		}
		if (!loading) void hydrateIsland();
	}

	for (const type of LOAD_EVENTS) el.addEventListener(type, onInteraction);
};

export default interactionDirective;
