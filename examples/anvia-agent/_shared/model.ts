import type { CompletionModel } from "@anvia/core/completion";
import { OpenAIClient } from "@anvia/openai";

export function createLiveModel(): CompletionModel {
  const completionApi = optionalEnvironment("OPENAI_COMPLETION_API") ?? "chat";

  if (completionApi !== "chat" && completionApi !== "responses") {
    throw new Error("OPENAI_COMPLETION_API must be either 'chat' or 'responses'");
  }

  const baseUrl = optionalEnvironment("OPENAI_BASEURL") ?? optionalEnvironment("OPENAI_BASE_URL");
  const clientOptions: ConstructorParameters<typeof OpenAIClient>[0] = {
    apiKey: requiredEnvironment("OPENAI_API_KEY"),
  };

  if (baseUrl !== undefined) {
    clientOptions.baseUrl = baseUrl;
  }

  const client = new OpenAIClient(clientOptions);

  return client.completionModel({
    modelId: requiredEnvironment("OPENAI_MODEL"),
    api: completionApi,
  });
}

function requiredEnvironment(name: string): string {
  const value = optionalEnvironment(name);

  if (value === undefined) {
    throw new Error(`Set ${name} in examples/anvia-agent/.env`);
  }

  return value;
}

function optionalEnvironment(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value === undefined || value.length === 0 ? undefined : value;
}
