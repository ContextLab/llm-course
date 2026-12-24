import { ApiError } from "./apiError";

/**
 * The sentence a reader sees when something fails. The engines' own messages name
 * internal tokens and function arguments (and tests pin them), so the ones a reader can
 * actually meet are put in plain words here. Anything else is shown as it is.
 */
const PLAIN: [RegExp, string][] = [
  [
    /weights_token .*(unknown|has no vocabulary)|saved in this tab but could not be restored/s,
    "That model is no longer in this browser's memory. Make it again, or load it from a file if you saved one.",
  ],
  [/preset 'zero' is invalid for the embedding/, "The embedding cannot be all zeros, because every token has to be a point on the sphere."],
  [/cannot be unit-normalized|degenerate/, "That would put a token at the center of the sphere, where it has no direction. Try another change."],
  [/non-finite entries|non-finite value/, "Those numbers are too large for the model to compute with. Try smaller ones."],
  [/not a Geometry Lab model file|model file is missing|model file carries no weights|must be a JSON object/, "This is not a model file saved from this tab."],
  [/this model file is corrupt|cannot be verified/, "This model file is damaged or was changed after it was saved, so it was not loaded."],
  [/different architectures/, "This model file was made for a model of a different size, so it cannot be loaded here."],
  [/prompt is empty after tokenization/, "Type at least one word."],
  [/too short after tokenization/, "That text is too short. Add a few more sentences."],
  [/weights are not finite|non-finite logits|cannot train from these weights|logits are -inf/, "Some weights have become too large to compute with. Go back to the values before your last edit, then try again."],
  [/HuggingFace dataset service: HTTP 429/, "Hugging Face is getting too many requests from your network right now. Wait a few minutes, then try again, or paste a text instead."],
  [/Could not reach the HuggingFace dataset service|HuggingFace dataset service: HTTP 5/, "The dataset could not be downloaded from Hugging Face. Check your internet connection, then try again."],
  [/Enter a HuggingFace dataset id/, "Type the name of a dataset, such as roneneldan/TinyStories."],
  [/HuggingFace dataset service|exposes no splits/, "Hugging Face cannot open that dataset. Check the spelling: the name has two parts, such as roneneldan/TinyStories. Some datasets need an account."],
  [/tokens \(.*the limit is \d+%\)/, "Almost none of these words are on the model's list, so it could only learn to predict <unk>. Use a text with more common words, or train a new model from scratch."],
  [/model file version .* is not supported/, "This file was saved by an older version of the page and cannot be loaded. Make the model again."],
  [/no string column|returned no non-empty text|no usable rows/, "There is no text in that dataset. Try another one, such as roneneldan/TinyStories."],
  [/training worker failed|worker failed to start/, "Training could not start. Reload the page and try again."],
  [/diverged|non-finite loss/, "Training became unstable and was stopped. Nothing was saved. Try fewer steps."],
  [/worker failed/, "Training stopped unexpectedly. Try again, or reload the page."],
];

export function errorText(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  if (e instanceof ApiError && e.type === "NetworkError") {
    return "The page could not download what it needs. Check your internet connection, then try again.";
  }
  for (const [pattern, plain] of PLAIN) if (pattern.test(message)) return plain;
  // What is left and speaks to a programmer: say what a reader can do about it.
  if (/architecture\.md|full stack|static (build|demo)|backend|export_static/.test(message)) {
    return "The page cannot do this with these settings. Change them, then try again.";
  }
  return message;
}

export function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}
