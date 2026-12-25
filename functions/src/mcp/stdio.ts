import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { makeServer } from "./tools";

// Separate entry point for local, account-free estimates. No Firebase initialization.
void makeServer().connect(new StdioServerTransport()).catch(() => {
  console.error("Could not start the TaxFront calculator server.");
  process.exitCode = 1;
});
