import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { parse } from "node-html-parser";
import { expect, test, vi } from "vitest";

import VideoPage from "../pages/videos/[...slug].astro";

vi.mock("astro:content", () => ({ getCollection: async () => [] }));
// Pass-through stand-ins, so only the page's own markup is rendered.
vi.mock(
	"~/layouts/SplashLayout.astro",
	() => import("~/components/PageShell.astro"),
);
vi.mock("~/components", async () => {
	const { default: PageShell } = await import("~/components/PageShell.astro");
	return { Stream: "div", Width: PageShell, Details: PageShell };
});

test("keeps the words and numbers of a transcript, without cue data", async () => {
	const container = await AstroContainer.create();
	const html = await container.renderToString(VideoPage, {
		props: {
			entry: {
				id: "abc",
				title: "Title",
				transcript: [
					"WEBVTT",
					'STYLE\n::cue(v[voice="Speaker1"]) { color: white }',
					"1\n00:00:01.000 --> 00:00:02.000\n<v Speaker1>a global network that\nmakes sites fast",
					"2\n00:00:02.000 --> 00:00:03.000\navailability went from 25% to 100%",
					"3\n00:00:03.000 --> 00:00:04.000\nopen warp-\nsettings and warp\n-settings",
				].join("\n\n"),
			},
		},
	});

	expect(
		parse(html)
			.querySelectorAll(".leading-8 p")
			.map((p) => p.textContent),
	).toEqual([
		"a global network that makes sites fast",
		"availability went from 25% to 100%",
		"open warp-settings and warp-settings",
	]);
});
