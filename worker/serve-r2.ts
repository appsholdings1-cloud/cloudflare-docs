/**
 * Serve an R2 object with its ETag, and answer conditional requests without
 * sending the body again. R2 evaluates the conditional headers, including weak
 * ETags, which Cloudflare produces when it compresses a response.
 */
export async function serveR2Object(
	request: Request,
	bucket: R2Bucket,
	key: string,
	contentType: string,
): Promise<Response> {
	let object: R2ObjectBody | R2Object | null;
	try {
		object = await bucket.get(key, { onlyIf: request.headers });
	} catch {
		// R2 throws on malformed ETags, such as an unquoted If-None-Match. Ignore
		// the conditions then: a bad request header should not cause a 500.
		object = await bucket.get(key);
	}

	if (!object) {
		const filename = key.slice(key.lastIndexOf("/") + 1);
		return new Response(`${filename} not found`, { status: 404 });
	}

	// R2 leaves out the body when a condition is not met.
	if (!("body" in object)) {
		const hasPrecondition =
			request.headers.has("If-Match") ||
			request.headers.has("If-Unmodified-Since");
		return new Response(null, {
			status: hasPrecondition ? 412 : 304,
			headers: { ETag: object.httpEtag },
		});
	}

	return new Response(object.body, {
		headers: { "Content-Type": contentType, ETag: object.httpEtag },
	});
}
