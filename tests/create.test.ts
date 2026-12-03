import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { Command } from "commander";
import { ZammadClient } from "../src/client.ts";
import { registerCreateCommand } from "../src/commands/create.ts";
import { ZammadApiError } from "../src/utils/errors.ts";

// Provide config via env vars so getConfig() doesn't throw
process.env.ZAMMAD_URL = "https://zammad.example.com";
process.env.ZAMMAD_TOKEN = "test-token";

describe("create command", () => {
	let createTicketSpy: ReturnType<typeof spyOn>;
	let exitSpy: ReturnType<typeof spyOn>;
	let errorSpy: ReturnType<typeof spyOn>;
	let logSpy: ReturnType<typeof spyOn>;

	beforeEach(() => {
		createTicketSpy = spyOn(ZammadClient.prototype, "createTicket").mockResolvedValue({
			id: 1,
			number: "10001",
			customer_id: 7,
		} as never);
		exitSpy = spyOn(process, "exit").mockImplementation((code?: number) => {
			throw new Error(`process.exit(${code})`);
		}) as never;
		errorSpy = spyOn(console, "error").mockImplementation(() => {});
		logSpy = spyOn(console, "log").mockImplementation(() => {});
	});

	afterEach(() => {
		createTicketSpy.mockRestore();
		exitSpy.mockRestore();
		errorSpy.mockRestore();
		logSpy.mockRestore();
	});

	async function runCreate(args: string[]) {
		const program = new Command();
		program.exitOverride();
		registerCreateCommand(program);
		await program.parseAsync(["node", "zammad", ...args]);
	}

	async function expectRejected(args: string[], message: string) {
		await expect(runCreate(args)).rejects.toThrow();
		expect(exitSpy).toHaveBeenCalledWith(1);
		expect(createTicketSpy).not.toHaveBeenCalled();
		expect(errorSpy.mock.calls[0][0]).toContain(message);
	}

	it("sends a public agent note with documented defaults", async () => {
		await runCreate(["create", "--title", "T", "-c", "a@b.com", "hello"]);

		expect(createTicketSpy).toHaveBeenCalledTimes(1);
		expect(createTicketSpy.mock.calls[0][0]).toEqual({
			title: "T",
			group: "Users",
			customer_id: "guess:a@b.com",
			state: "open",
			article: {
				subject: "T",
				body: "hello",
				type: "note",
				sender: "Agent",
				internal: false,
				content_type: "text/html",
			},
		});
		const stdoutLines = logSpy.mock.calls.map((call: unknown[]) => String(call[0]));
		expect(stdoutLines).toEqual([
			expect.stringContaining("Ticket #10001 created (id 1)"),
			expect.stringContaining("zammad tickets show 1"),
		]);
	});

	it("sends an email article to the customer with -t email", async () => {
		await runCreate([
			"create",
			"--title",
			"T",
			"-c",
			"a@b.com",
			"-g",
			"Support",
			"-s",
			"new",
			"--subject",
			"Custom subject",
			"-t",
			"email",
			"line1\nline2",
		]);

		expect(createTicketSpy.mock.calls[0][0]).toEqual({
			title: "T",
			group: "Support",
			customer_id: "guess:a@b.com",
			state: "new",
			article: {
				subject: "Custom subject",
				body: "line1<br>\nline2",
				type: "email",
				sender: "Agent",
				internal: false,
				content_type: "text/html",
				to: "a@b.com",
			},
		});
	});

	it("sends an internal note with -i", async () => {
		await runCreate(["create", "--title", "T", "-c", "a@b.com", "-i", "hello"]);

		const params = createTicketSpy.mock.calls[0][0] as { article: Record<string, unknown> };
		expect(params.article).toMatchObject({ type: "note", internal: true });
		expect(params.article.to).toBeUndefined();
	});

	it("prints the created ticket as JSON with --json", async () => {
		await runCreate(["create", "--title", "T", "-c", "a@b.com", "--json", "hello"]);

		expect(logSpy).toHaveBeenCalledTimes(1);
		expect(JSON.parse(String(logSpy.mock.calls[0][0]))).toEqual({
			id: 1,
			number: "10001",
			customer_id: 7,
		});
	});

	it("rejects -i combined with -t email", async () => {
		await expectRejected(
			["create", "--title", "T", "-c", "a@b.com", "-t", "email", "-i", "hello"],
			"--internal cannot be combined with --type email.",
		);
	});

	it("rejects an explicit empty-string positional", async () => {
		await expectRejected(
			["create", "--title", "T", "-c", "a@b.com", ""],
			"Message cannot be empty.",
		);
	});

	it("rejects a missing --title", async () => {
		await expectRejected(["create", "-c", "a@b.com", "hello"], "Missing required option --title.");
	});

	it("rejects a missing --customer", async () => {
		await expectRejected(
			["create", "--title", "T", "hello"],
			"Missing required option --customer.",
		);
	});

	it("rejects a malformed customer email", async () => {
		await expectRejected(
			["create", "--title", "T", "-c", "not-an-email", "hello"],
			'Invalid customer email: "not-an-email".',
		);
	});

	it("rejects an invalid --type", async () => {
		await expectRejected(
			["create", "--title", "T", "-c", "a@b.com", "-t", "web", "hello"],
			'Invalid value for --type: "web". Expected one of: note, email.',
		);
	});

	it("exits 1 and reports the API error on failure", async () => {
		createTicketSpy.mockRejectedValue(
			new ZammadApiError(422, "Group could not be found", "/api/v1/tickets"),
		);

		await expect(runCreate(["create", "--title", "T", "-c", "a@b.com", "hello"])).rejects.toThrow();

		expect(exitSpy).toHaveBeenCalledWith(1);
		expect(errorSpy.mock.calls[0][0]).toContain("Group could not be found");
	});
});

describe("create command - no token leak", () => {
	let fetchSpy: ReturnType<typeof spyOn>;

	beforeEach(() => {
		fetchSpy = spyOn(globalThis, "fetch");
	});

	afterEach(() => {
		fetchSpy.mockRestore();
	});

	it("never includes the token in a thrown ZammadApiError", async () => {
		const token = "super-secret-token-xyz";
		fetchSpy.mockResolvedValueOnce(
			new Response("Unauthorized", {
				status: 401,
				headers: { "Content-Type": "text/plain" },
			}),
		);

		const client = new ZammadClient({ url: "https://zammad.example.com", token });

		let caught: unknown;
		try {
			await client.createTicket({
				title: "T",
				group: "Users",
				customer_id: "guess:a@b.com",
				article: { body: "hello" },
			});
		} catch (err) {
			caught = err;
		}

		expect(caught).toBeInstanceOf(ZammadApiError);
		const error = caught as ZammadApiError;
		expect(error.message).not.toContain(token);
		expect(error.stack ?? "").not.toContain(token);
	});
});
