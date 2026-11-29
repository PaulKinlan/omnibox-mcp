/**
 * MCP Registry Module
 * Stores and manages discovered capabilities from all connected MCP servers
 */

export class MCPRegistry {
  constructor() {
    // Map<string, {serverId: string, tool: MCPTool}>
    // Key format: "serverId:toolName"
    this.tools = new Map();

    // Map<string, {serverId: string, resource: MCPResource}>
    // Key format: resource URI
    this.resources = new Map();

    // Map<string, {serverId: string, template: MCPResourceTemplate}>
    // Key format: "serverId:uriTemplate"
    this.resourceTemplates = new Map();

    // Map<string, {serverId: string, prompt: MCPPrompt}>
    // Key format: "serverId:promptName"
    this.prompts = new Map();
  }

  /**
   * Register tools from a server
   * @param {string} serverId - Server ID
   * @param {Array} tools - Array of tool objects
   */
  registerTools(serverId, tools) {
    if (!Array.isArray(tools)) {
      console.warn("registerTools: tools must be an array");
      return;
    }

    for (const tool of tools) {
      const key = `${serverId}:${tool.name}`;
      this.tools.set(key, { serverId, tool });
      console.log(`Registered tool: ${tool.name} from ${serverId}`);
    }
  }

  /**
   * Register resources from a server
   * @param {string} serverId - Server ID
   * @param {Array} resources - Array of resource objects
   */
  registerResources(serverId, resources) {
    if (!Array.isArray(resources)) {
      console.warn("registerResources: resources must be an array");
      return;
    }

    for (const resource of resources) {
      // Use URI as key for direct lookup
      this.resources.set(resource.uri, { serverId, resource });
      console.log(`Registered resource: ${resource.uri} from ${serverId}`);
    }
  }

  /**
   * Register resource templates from a server
   * @param {string} serverId - Server ID
   * @param {Array} templates - Array of resource template objects
   */
  registerResourceTemplates(serverId, templates) {
    if (!Array.isArray(templates)) {
      console.warn("registerResourceTemplates: templates must be an array");
      return;
    }

    for (const template of templates) {
      const key = `${serverId}:${template.uriTemplate}`;
      this.resourceTemplates.set(key, { serverId, template });
      console.log(
        `Registered resource template: ${template.uriTemplate} from ${serverId}`
      );
    }
  }

  /**
   * Register prompts from a server
   * @param {string} serverId - Server ID
   * @param {Array} prompts - Array of prompt objects
   */
  registerPrompts(serverId, prompts) {
    if (!Array.isArray(prompts)) {
      console.warn("registerPrompts: prompts must be an array");
      return;
    }

    for (const prompt of prompts) {
      const key = `${serverId}:${prompt.name}`;
      this.prompts.set(key, { serverId, prompt });
      console.log(`Registered prompt: ${prompt.name} from ${serverId}`);
    }
  }

  /**
   * Find a tool by name, optionally filtering by server hint
   * @param {string} name - Tool name
   * @param {string} [serverHint] - Optional server name/ID hint
   * @returns {{serverId: string, tool: Object}|null}
   */
  findTool(name, serverHint = null) {
    // If server hint provided, try direct lookup first
    if (serverHint) {
      const key = `${serverHint}:${name}`;
      if (this.tools.has(key)) {
        return this.tools.get(key);
      }
    }

    // Search through all tools
    for (const value of this.tools.values()) {
      if (value.tool.name === name) {
        // If server hint provided, check if it matches
        if (serverHint && !value.serverId.startsWith(serverHint)) {
          continue;
        }
        return value;
      }
    }

    return null;
  }

  /**
   * Find a resource by URI
   * @param {string} uri - Resource URI
   * @returns {{serverId: string, resource: Object}|null}
   */
  findResource(uri) {
    return this.resources.get(uri) || null;
  }

  /**
   * Match a URI against registered resource templates
   * @param {string} uri - URI to match
   * @returns {{serverId: string, template: Object}|null}
   */
  matchResourceTemplate(uri) {
    for (const value of this.resourceTemplates.values()) {
      const { template } = value;

      // Convert URI template to regex pattern while escaping literal regex metacharacters
      const pattern = template.uriTemplate
        .split(/(\{[^}]+\})/)
        .map((segment) =>
          segment.startsWith("{") && segment.endsWith("}")
            ? "([^/]+)"
            : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        )
        .join("");
      const regex = new RegExp(`^${pattern}$`);

      if (regex.test(uri)) {
        return value;
      }
    }

    return null;
  }

  /**
   * Find a prompt by name, optionally filtering by server hint
   * @param {string} name - Prompt name
   * @param {string} [serverHint] - Optional server name/ID hint
   * @returns {{serverId: string, prompt: Object}|null}
   */
  findPrompt(name, serverHint = null) {
    // If server hint provided, try direct lookup first
    if (serverHint) {
      const key = `${serverHint}:${name}`;
      if (this.prompts.has(key)) {
        return this.prompts.get(key);
      }
    }

    // Search through all prompts
    for (const value of this.prompts.values()) {
      if (value.prompt.name === name) {
        // If server hint provided, check if it matches
        if (serverHint && !value.serverId.startsWith(serverHint)) {
          continue;
        }
        return value;
      }
    }

    return null;
  }

  /**
   * Get all capabilities formatted for system prompt
   * @returns {{tools: Array, resources: Array, prompts: Array}}
   */
  getAllCapabilities() {
    const tools = [];
    const resources = [];
    const prompts = [];

    // Collect all tools
    for (const [key, value] of this.tools.entries()) {
      tools.push({
        serverId: value.serverId,
        name: value.tool.name,
        description: value.tool.description,
        inputSchema: value.tool.inputSchema,
      });
    }

    // Collect all resources
    for (const [uri, value] of this.resources.entries()) {
      resources.push({
        serverId: value.serverId,
        uri: value.resource.uri,
        name: value.resource.name,
        mimeType: value.resource.mimeType,
        description: value.resource.description,
      });
    }

    // Collect all resource templates
    for (const [key, value] of this.resourceTemplates.entries()) {
      resources.push({
        serverId: value.serverId,
        uriTemplate: value.template.uriTemplate,
        name: value.template.name,
        mimeType: value.template.mimeType,
        description: value.template.description,
        isTemplate: true,
      });
    }

    // Collect all prompts
    for (const [key, value] of this.prompts.entries()) {
      prompts.push({
        serverId: value.serverId,
        name: value.prompt.name,
        description: value.prompt.description,
        arguments: value.prompt.arguments,
      });
    }

    return { tools, resources, prompts };
  }

  /**
   * Format all capabilities as text for system prompt
   * @returns {string}
   */
  getAllForPrompt() {
    const { tools, resources, prompts } = this.getAllCapabilities();

    let text = "";

    // Format tools
    if (tools.length > 0) {
      text += "## Available MCP Tools\n\n";
      for (const tool of tools) {
        text += `### ${tool.name} (from ${tool.serverId})\n`;

        const obj = {
          name: tool.name,
          tool: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        };

        text += JSON.stringify(obj, null, 2) + "\n";
      }
    }

    // // Format resources
    // if (resources.length > 0) {
    //   text += "## Available MCP Resources\n\n";
    //   for (const resource of resources) {
    //     if (resource.isTemplate) {
    //       text += `### Template: ${resource.name} (from ${resource.serverId})\n`;
    //       text += `URI Template: \`${resource.uriTemplate}\`\n`;
    //     } else {
    //       text += `### ${resource.name} (from ${resource.serverId})\n`;
    //       text += `URI: \`${resource.uri}\`\n`;
    //     }
    //     if (resource.mimeType) {
    //       text += `MIME Type: ${resource.mimeType}\n`;
    //     }
    //     if (resource.description) {
    //       text += `${resource.description}\n`;
    //     }
    //     text += "\n";
    //   }
    // }

    // Format prompts
    if (prompts.length > 0) {
      text += "## Available MCP Prompts\n\n";
      for (const prompt of prompts) {
        text += `### ${prompt.name} (from ${prompt.serverId})\n`;
        if (prompt.description) {
          text += `${prompt.description}\n`;
        }
        if (prompt.arguments && prompt.arguments.length > 0) {
          text += `**Arguments:**\n`;
          for (const arg of prompt.arguments) {
            text += `- \`${arg.name}\`${
              arg.required ? " (required)" : " (optional)"
            }`;
            if (arg.description) {
              text += `: ${arg.description}`;
            }
            text += "\n";
          }
        }
        text += "\n";
      }
    }

    return text;
  }

  /**
   * Clear all capabilities for a specific server
   * @param {string} serverId - Server ID
   */
  clear(serverId) {
    // Remove tools from this server
    for (const [key, value] of this.tools.entries()) {
      if (value.serverId === serverId) {
        this.tools.delete(key);
      }
    }

    // Remove resources from this server
    for (const [key, value] of this.resources.entries()) {
      if (value.serverId === serverId) {
        this.resources.delete(key);
      }
    }

    // Remove resource templates from this server
    for (const [key, value] of this.resourceTemplates.entries()) {
      if (value.serverId === serverId) {
        this.resourceTemplates.delete(key);
      }
    }

    // Remove prompts from this server
    for (const [key, value] of this.prompts.entries()) {
      if (value.serverId === serverId) {
        this.prompts.delete(key);
      }
    }

    console.log(`Cleared all capabilities for server: ${serverId}`);
  }

  /**
   * Clear all capabilities from all servers
   */
  clearAll() {
    this.tools.clear();
    this.resources.clear();
    this.resourceTemplates.clear();
    this.prompts.clear();
    console.log("Cleared all capabilities from registry");
  }

  /**
   * Get statistics about registered capabilities
   * @returns {{tools: number, resources: number, templates: number, prompts: number}}
   */
  getStats() {
    return {
      tools: this.tools.size,
      resources: this.resources.size,
      templates: this.resourceTemplates.size,
      prompts: this.prompts.size,
    };
  }
}
