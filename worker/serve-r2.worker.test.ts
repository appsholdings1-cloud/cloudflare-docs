import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

const bindings = env as unknown as Env;
const BODY = "x".repeat(10_000);
const LONG_AGO = "Thu, 01 Jan 1970 00:00:00 GMT";
const TOMORROW = new Date(Date.now() + 86_400_000).toUTCString();

describe.each([
	[
		"/llms-full.txt",
		"v1/cloudflare-docs-llms-full/llms-full.txt",
		"text/markdown; charset=utf-8",
	],
	[
		"/workers/llms-full.txt",
		"v1/cloudflare-docs-llms-full/workers/llms-full.txt",
		"text/markdown; charset=utf-8",
	],
	[
		"/openapi.json",
		"v1/cloudflare-api-schemas/openapi.json",
		"application/json; charset=utf-8",
	],
	[
		"/.well-known/mcp/server-card.json",
		"v1/cloudflare-mcps/server-card.json",
		"application/json; charset=utf-8",
	],
])("R2 route %s", (pathname, key, contentType) => {
	let etag: string;

	const load = (headers: HeadersInit = {}, method = "GET") =>
		SELF.fetch(`http://fakehost${pathname}`, { method, headers });

	beforeEach(async () => {
		const object = await bindings.MIDDLECACHE.put(key, BODY);
		etag = object!.httpEtag;
	});

	it("returns the body, content type and ETag", async () => {
		const response = await load();
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Type")).toBe(contentType);
		expect(response.headers.get("ETag")).toBe(etag);
		expect(response.headers.has("Cache-Control")).toBe(false);
		expect(await response.text()).toBe(BODY);
	});

	it("returns 304 when the ETag still matches", async () => {
		for (const value of [etag, `W/${etag}`, `"other", W/${etag}`, "*"]) {
			for (const method of ["GET", "HEAD"]) {
				const response = await load({ "If-None-Match": value }, method);
				expect(response.status, `${method} ${value}`).toBe(304);
				expect(response.headers.get("ETag")).toBe(etag);
				expect(await response.text()).toBe("");
			}
		}
	});

	it("returns the new body once the object changes", async () => {
		await bindings.MIDDLECACHE.put(key, "changed");
		const response = await load({ "If-None-Match": etag });
		expect(response.status).toBe(200);
		expect(response.headers.get("ETag")).not.toBe(etag);
		expect(await response.text()).toBe("changed");
	});

	it("honours If-Modified-Since", async () => {
		const unchanged = await load({ "If-Modified-Since": TOMORROW });
		expect(unchanged.status).toBe(304);

		const changed = await load({ "If-Modified-Since": LONG_AGO });
		expect(changed.status).toBe(200);
		expect(await changed.text()).toBe(BODY);
	});

	it("returns 412 when a precondition fails", async () => {
		for (const [name, value] of [
			["If-Match", '"other"'],
			["If-Unmodified-Since", LONG_AGO],
		]) {
			const response = await load({ [name]: value });
			expect(response.status).toBe(412);
			expect(await response.text()).toBe("");
		}

		const met = await load({ "If-Match": etag });
		expect(met.status).toBe(200);
		expect(await met.text()).toBe(BODY);
	});

	it("ignores malformed ETags", async () => {
		for (const value of [etag.replaceAll('"', ""), "", '"unclosed']) {
			const response = await load({ "If-None-Match": value });
			expect(response.status, value).toBe(200);
			expect(await response.text()).toBe(BODY);
		}
	});

	it("answers HEAD without a body", async () => {
		const response = await load({}, "HEAD");
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Type")).toBe(contentType);
		expect(response.headers.get("ETag")).toBe(etag);
		expect(await response.text()).toBe("");
	});

	it("returns 404 when the object is missing", async () => {
		await bindings.MIDDLECACHE.delete(key);
		const response = await load({ "If-None-Match": etag });
		expect(response.status).toBe(404);
		expect(await response.text()).toBe(
			`${pathname.slice(pathname.lastIndexOf("/") + 1)} not found`,
		);
	});
});
