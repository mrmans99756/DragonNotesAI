import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import type { AIModel } from "@shared/schema";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

const NOTES_PROMPT = `You are an expert Dungeons & Dragons chronicler and lore keeper. You have received a transcription of a D&D session recording. Your task is to transform this raw transcription into beautifully structured, detailed session notes that a DM or players can reference for future sessions.

Structure the notes using these sections (skip any section if the information is not present, but always include the Summary):

# Session Chronicle

## Session Summary
Write a compelling 2-3 paragraph narrative summary of the session's events, written in an engaging fantasy style.

## Party Members Present
List the player characters who participated. Include player names in parentheses if mentioned.

## Key Events
A chronological, bulleted timeline of the major events, decisions, and story beats of the session.

## NPCs Encountered
List NPCs (non-player characters) the party interacted with. Include a brief note on each person's role, attitude toward the party, or importance.

## Locations Visited
Describe the places the party traveled to or explored during this session.

## Combat Encounters
Detail any battles, skirmishes, or confrontations. Include who fought, the outcome, and any notable moments.

## Treasure & Rewards
List any items, gold, magic items, experience points, or other rewards the party received.

## Important Lore & Information
Key world-building details, secrets revealed, clues found, or important information the party learned.

## Unresolved Hooks & Cliffhangers
Open plot threads, unanswered questions, impending threats, or story elements left unresolved.

## DM Notes
Any meta-observations about session pacing, player engagement, story direction, or things to remember for next time.

---

Be thorough but precise. If a section has no content from the transcription, write "Nothing to report this session." Do not invent information not present in the transcription. Preserve all character names, place names, and item names exactly as mentioned.

Here is the transcription:

`;

export async function generateNotes(
  transcription: string,
  model: AIModel
): Promise<string> {
  const prompt = NOTES_PROMPT + transcription;

  if (model === "gpt-5.4") {
    const response = await openai.chat.completions.create({
      model: "gpt-5.4",
      messages: [{ role: "user", content: prompt }],
      max_completion_tokens: 8192,
    });
    return response.choices[0]?.message?.content || "";
  }

  if (model === "gpt-4o") {
    const response = await openai.chat.completions.create({
      model: "gpt-5.2",
      messages: [{ role: "user", content: prompt }],
      max_completion_tokens: 8192,
    });
    return response.choices[0]?.message?.content || "";
  }

  // Claude (Sonnet or Opus)
  const claudeModel = model === "claude-opus-4-6" ? "claude-opus-4-6" : "claude-sonnet-4-6";
  const message = await anthropic.messages.create({
    model: claudeModel,
    max_tokens: 8192,
    messages: [{ role: "user", content: prompt }],
  });
  const content = message.content[0];
  return content.type === "text" ? content.text : "";
}
