import * as clack from "@clack/prompts";
import type { Command } from "commander";
import pc from "picocolors";
import { ZammadClient } from "../client.ts";
import { getConfig } from "../config.ts";
import { handleError, InputError } from "../utils/errors.ts";
import { toHtmlBody } from "../utils/parse.ts";

const ARTICLE_TYPES = ["note", "email"] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function registerCreateCommand(program: Command): void {
	program
		.command("create [message]")
		.description("Create a ticket for a customer, who is created if unknown")
		.option("--title <title>", "Ticket title (required)")
		.option("-c, --customer <email>", "Customer email address (required)")
		.option("-g, --group <name>", "Target group", "Users")
		.option("-s, --state <state>", "Initial state", "open")
		.option("--subject <subject>", "Article subject (defaults to the title)")
		.option("-t, --type <type>", "Article type: note, email (email is sent to the customer)")
		.option("-i, --internal", "Make the first article an internal note", false)
		.option("--json", "Print the created ticket as JSON", false)
		.action(async (message, opts) => {
			try {
				const config = getConfig();
				const client = new ZammadClient(config);

				const title = opts.title;
				if (!title || title.trim().length === 0) {
					throw new InputError("Missing required option --title.");
				}

				const customer = opts.customer;
				if (!customer || customer.trim().length === 0) {
					throw new InputError("Missing required option --customer.");
				}
				if (!EMAIL_RE.test(customer)) {
					throw new InputError(`Invalid customer email: "${customer}".`);
				}

				const type = opts.type ?? "note";
				if (!ARTICLE_TYPES.includes(type)) {
					throw new InputError(
						`Invalid value for --type: "${type}". Expected one of: ${ARTICLE_TYPES.join(", ")}.`,
					);
				}
				if (opts.internal && type === "email") {
					throw new InputError("--internal cannot be combined with --type email.");
				}

				let body = message;
				if (message === undefined) {
					const result = await clack.text({
						message: `New ticket for ${customer}:`,
						placeholder: "Describe the request…",
						validate: (val) =>
							!val || val.trim().length === 0 ? "Message cannot be empty" : undefined,
					});
					if (clack.isCancel(result)) {
						clack.cancel("Ticket creation cancelled.");
						process.exit(0);
					}
					body = result;
				}
				if (!body || body.trim().length === 0) {
					throw new InputError("Message cannot be empty.");
				}

				const ticket = await client.createTicket({
					title,
					group: opts.group,
					// `guess:` makes Zammad create the customer when the email is unknown.
					customer_id: `guess:${customer}`,
					state: opts.state,
					article: {
						subject: opts.subject ?? title,
						body: toHtmlBody(body),
						type,
						sender: "Agent",
						internal: opts.internal,
						content_type: "text/html",
						...(type === "email" && { to: customer }),
					},
				});

				if (opts.json) {
					console.log(JSON.stringify(ticket, null, 2));
					return;
				}
				console.log(`${pc.green("✔")} Ticket #${ticket.number} created (id ${ticket.id})`);
				console.log(pc.dim(`  zammad tickets show ${ticket.id}`));
			} catch (err) {
				handleError(err);
			}
		});
}
