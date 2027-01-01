import reactRenderer from "@astrojs/react/server.js";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { parse } from "node-html-parser";
import { expect, test } from "vitest";

import Sponsorships from "~/pages/sponsorships.astro";

async function renderGrid() {
	const container = await AstroContainer.create();
	container.addServerRenderer({
		name: "@astrojs/react",
		renderer: reactRenderer,
	});
	const root = parse(await container.renderToString(Sponsorships));
	const grid = root.querySelector(".sponsorship-grid");
	if (!grid) throw new Error("Sponsorship grid not found");
	return grid;
}

test("sponsor logos do not share SVG ids", async () => {
	const grid = await renderGrid();
	const ids = grid.querySelectorAll("[id]").map((element) => element.id);

	expect(ids.length).toBeGreaterThan(0);
	expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);

	for (const svg of grid.querySelectorAll("svg")) {
		const ownIds = svg.querySelectorAll("[id]").map((element) => element.id);
		const references = [
			...svg.outerHTML.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g),
		].map((match) => match[1] ?? match[2]);
		expect(ownIds).toEqual(expect.arrayContaining(references));
	}
});

test("every sponsor logo link is named after its sponsor", async () => {
	const grid = await renderGrid();
	const cards = grid.querySelectorAll(".sponsorship");

	expect(cards.length).toBeGreaterThan(0);
	for (const card of cards) {
		expect(
			card.querySelector(".sponsorship-icon")?.getAttribute("aria-label"),
		).toBe(`Visit ${card.querySelector("h3")?.textContent}`);
	}
});
