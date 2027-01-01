import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { parse } from "node-html-parser";
import { expect, test, vi } from "vitest";

import Glossary from "./Glossary.astro";

vi.mock("astro:content", () => ({
	getCollection: async () => [
		{
			id: "example",
			data: {
				productName: "Example",
				entries: Array.from({ length: 21 }, (_, index) => ({
					term: `term ${index}`,
					general_definition: "a definition",
				})),
			},
		},
	],
}));

test("shows 20 terms before the first click on View more terms", async () => {
	const container = await AstroContainer.create();
	const root = parse(await container.renderToString(Glossary));
	const rows = root.querySelectorAll("#glossary-table tbody tr");

	expect(rows).toHaveLength(21);
	expect(rows.filter((row) => !row.classList.contains("hidden"))).toHaveLength(
		20,
	);
	expect(root.querySelector("#glossary-button")).not.toBeNull();
});
