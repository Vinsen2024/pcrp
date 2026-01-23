import { evaluateVectorFilter } from "../../../../../../services/extensions/vector-filter/service.js";

const getMode = () => (process.env.VECTOR_FILTER_MODE || "local").toLowerCase();
const getUrl = () => process.env.VECTOR_FILTER_URL;

const sanitizeError = (error) => {
  if (!error) return "unknown error";
  const message = String(error.message || error);
  if (message.length > 120) return `${message.slice(0, 117)}...`;
  return message;
};

const evaluateHttp = async (text, topic) => {
  const url = getUrl();
  if (!url) {
    throw new Error("VECTOR_FILTER_URL not set");
  }

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, topic }),
    });
  } catch (error) {
    throw new Error(`request failed: ${sanitizeError(error)}`);
  }

  if (!response.ok) {
    throw new Error(`upstream status ${response.status}`);
  }

  const payload = await response.json();
  return {
    risk_score: payload.risk_score ?? 0,
    hit_topic: payload.hit_topic ?? null,
    evidence: payload.evidence ?? "",
  };
};

export const vectorFilterClient = {
  async evaluate(text, topic) {
    const mode = getMode();
    if (mode === "http") {
      return evaluateHttp(text, topic);
    }
    return evaluateVectorFilter({ text, topic });
  },
};
