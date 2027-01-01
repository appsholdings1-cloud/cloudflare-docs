import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { expect, test, vi } from "vitest";

import ProductChangelog from "../components/cf/ProductChangelog.astro";
import * as areaFeed from "../pages/changelog/rss/[area].xml";
import * as productFeed from "../pages/changelog/rss/[product].xml";

vi.mock("astro:content", async () => {
	const { z } = await import("astro/zod");
	const directory = [
		{
			id: "access",
			digest: "access-digest",
			data: { name: "Access", entry: { group: "Cloudflare One" } },
		},
	];
	const post = (slug: string, hidden: boolean) => ({
		id: `access/${slug}`,
		digest: `${slug}-digest`,
		data: {
			title: `Title of ${slug}`,
			date: new Date("2026-01-01"),
			products: [],
			hidden,
			publish_future_dated_entry: false,
			updates: [],
		},
	});
	const collections: Record<string, unknown[]> = {
		directory,
		changelog: [post("visible-post", false), post("hidden-post", true)],
	};

	return {
		getCollection: async (id: string, filter?: (entry: unknown) => boolean) =>
			structuredClone(collections[id] ?? []).filter(filter ?? (() => true)),
		getEntry: async () => directory[0],
		getEntries: async () => directory,
		reference: () =>
			z.any().transform((ref) => (typeof ref === "string" ? { id: ref } : ref)),
		render: async () => ({ Content: "p" }),
	};
});

vi.mock("~/util/container", () => ({ entryToString: async () => "<p></p>" }));
vi.mock("~/util/changelog-git", () => ({
	livePostPubDate: (date: Date) => date,
	liveUpdates: () => [],
}));

test.each([
	["product", productFeed],
	["area", areaFeed],
])("the %s feed and its cache key leave out hidden posts", async (_, feed) => {
	const [path] = await feed.getStaticPaths();
	const response = await feed.GET({ ...path, locals: {} } as never);
	const xml = await response.text();

	expect(xml).toContain("Title of visible-post");
	expect(xml).not.toContain("hidden-post");
	expect(path.cacheKey).toContain("visible-post-digest");
	expect(path.cacheKey).not.toContain("hidden-post");
});

test.each([{ product: "access" }, { area: "Cloudflare One" }])(
	"ProductChangelog leaves out hidden posts for %o",
	async (props) => {
		const container = await AstroContainer.create();
		const html = await container.renderToString(ProductChangelog, { props });

		expect(html).toContain("Title of visible-post");
		expect(html).not.toContain("hidden-post");
	},
);
