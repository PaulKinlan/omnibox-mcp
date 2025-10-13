import { z } from "zod";

// Global command registry
// Each command has:
// - description: Human-readable description for the LLM
// - inputSchema: Zod schema defining expected parameters
// - exec: Async function that executes the command

// Helper function to get command description for LLM prompt

// Helper function to execute a command
export async function executeCommand(provider, command, params) {
  if (!commands[provider]) {
    throw new Error(`Unknown provider: ${provider}`);
  }

  if (!commands[provider][command]) {
    throw new Error(`Unknown command: ${provider}.${command}`);
  }

  const commandConfig = commands[provider][command];

  // Validate parameters against schema
  const validatedParams = commandConfig.inputSchema.parse(params);

  // Execute the command
  return await commandConfig.exec(validatedParams);
}
