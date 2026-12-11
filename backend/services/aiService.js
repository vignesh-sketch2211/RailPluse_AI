const { INCIDENT_CATEGORIES } = require('../models/Incident');

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_OPENROUTER_MODEL = 'google/gemini-2.5-flash';

const resolveProviderConfig = () => {
  const explicitProvider = (process.env.AI_PROVIDER || '').toLowerCase().trim();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY);

  if (explicitProvider === 'openrouter' || (!explicitProvider && hasOpenRouter && !hasGemini)) {
    if (!hasOpenRouter) {
      const err = new Error('OPENROUTER_API_KEY is missing in environment variables.');
      err.statusCode = 503;
      throw err;
    }
    return {
      provider: 'openrouter',
      apiKey: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
    };
  }

  if (hasGemini) {
    return {
      provider: 'gemini',
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    };
  }

  const err = new Error(
    'No AI provider API key configured. Set GEMINI_API_KEY or OPENROUTER_API_KEY in backend/.env.'
  );
  err.statusCode = 503;
  throw err;
};

/**
 * Converts a remote image URL or data URI into { mimeType, base64Data, dataUri }.
 */
const loadImageAsBase64 = async (imageUrl) => {
  if (!imageUrl) return null;

  if (imageUrl.startsWith('data:')) {
    const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      throw new Error('Malformed image data URI provided to AI vision service.');
    }
    return {
      mimeType: match[1],
      base64Data: match[2],
      dataUri: imageUrl,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(imageUrl, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Failed to fetch image from storage (${response.status})`);
    }
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const mimeType = contentType.split(';')[0].trim();
    const arrayBuffer = await response.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');

    return {
      mimeType,
      base64Data,
      dataUri: `data:${mimeType};base64,${base64Data}`,
    };
  } finally {
    clearTimeout(timeout);
  }
};

/**
 * Extracts clean JSON from LLM text output (stripping markdown fences if any).
 */
const parseStrictJson = (rawText) => {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty response received from AI service.');
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    throw new Error(`AI returned non-JSON payload: ${cleaned.slice(0, 200)}`);
  }
};

/**
 * Calls either Google Gemini REST API or OpenRouter Chat Completions with multimodal support.
 */
const callMultimodalJsonLLM = async ({ systemPrompt, userPrompt, images = [] }) => {
  const { provider, apiKey, model } = resolveProviderConfig();
  const loadedImages = (await Promise.all(images.filter(Boolean).map(loadImageAsBase64))).filter(Boolean);

  if (provider === 'gemini') {
    const parts = [{ text: userPrompt }];
    for (const img of loadedImages) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      const err = new Error(`Gemini API error (${response.status}): ${errBody}`);
      err.statusCode = 502;
      throw err;
    }

    const data = await response.json();
    const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return parseStrictJson(candidateText);
  }

  // OpenRouter provider
  const contentParts = [{ type: 'text', text: userPrompt }];
  for (const img of loadedImages) {
    contentParts.push({
      type: 'image_url',
      image_url: { url: img.dataUri },
    });
  }

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': process.env.CLIENT_URL || 'http://localhost:5173',
      'X-Title': 'RailMadad AI',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: contentParts },
      ],
    }),
  });

  if (!response.ok) {
    const errBody = await response.text();
    const err = new Error(`OpenRouter API error (${response.status}): ${errBody}`);
    err.statusCode = 502;
    throw err;
  }

  const data = await response.json();
  const messageContent = data?.choices?.[0]?.message?.content;
  return parseStrictJson(messageContent);
};

/**
 * Analyzes a passenger railway complaint (multilingual text + optional image).
 * Returns strict JSON:
 * { category, subCategory, severityScore, translatedEnglishText, summary, isSpamOrFake, recommendedAction, detectedLanguage }
 */
const analyzeComplaint = async ({ text, imageUrl = null, trainNumber, coachNumber, language = 'Auto' }) => {
  const systemPrompt = `You are RailMadad AI, an expert Indian Railways incident triage & multimodal vision officer.
Analyze the passenger's complaint (which may be in Tamil, Hindi, English, Telugu, Malayalam, or Hinglish/Tanglish) and any attached photograph.

You MUST respond strictly as a single JSON object matching these exact keys and constraints:
{
  "category": one of ["Medical", "Security", "Electrical", "Cleanliness", "Catering"],
  "subCategory": short string (e.g. "AC Failure", "Bio-Toilet Overflow", "Medical Emergency", "Unattended Baggage", "Stale Food", "Socket Sparking"),
  "severityScore": integer from 1 to 5 (5 = life-threatening medical/fire/security emergency, 4 = urgent electrical hazard/major sanitation block/harassment, 3 = AC/water/fan breakdown or food spoilage, 2 = minor cleaning/light issue, 1 = trivial inquiry/minor feedback),
  "detectedLanguage": one of ["English", "Hindi", "Tamil", "Telugu", "Malayalam", "Other"],
  "translatedEnglishText": accurate natural English translation of the passenger complaint,
  "summary": concise 1-sentence operational English summary for railway ground staff (max 25 words),
  "isSpamOrFake": boolean (true ONLY if pure gibberish, spam advertisement, or an uploaded image clearly unrelated to railway coaches/incidents while text is nonsensical),
  "recommendedAction": concrete 1-sentence dispatch instruction for the next junction staff
}`;

  const userPrompt = `Train Number: ${trainNumber}
Coach Number: ${coachNumber}
Declared/Preferred Language: ${language}
Passenger Complaint Text: "${text}"
Attached Evidence Image: ${imageUrl ? 'Yes (see attached image; verify visual severity and match with complaint)' : 'No image attached'}`;

  const raw = await callMultimodalJsonLLM({
    systemPrompt,
    userPrompt,
    images: imageUrl ? [imageUrl] : [],
  });

  const normalizedCategory = INCIDENT_CATEGORIES.includes(raw.category) ? raw.category : 'Cleanliness';
  const parsedSeverity = Number.parseInt(raw.severityScore, 10);
  const severityScore = Number.isFinite(parsedSeverity) ? Math.min(5, Math.max(1, parsedSeverity)) : 3;

  return {
    category: normalizedCategory,
    subCategory: typeof raw.subCategory === 'string' && raw.subCategory.trim() ? raw.subCategory.trim() : 'General',
    severityScore,
    detectedLanguage: typeof raw.detectedLanguage === 'string' ? raw.detectedLanguage : language || 'English',
    translatedEnglishText:
      typeof raw.translatedEnglishText === 'string' && raw.translatedEnglishText.trim()
        ? raw.translatedEnglishText.trim()
        : text,
    summary:
      typeof raw.summary === 'string' && raw.summary.trim()
        ? raw.summary.trim()
        : `${normalizedCategory} issue reported in coach ${coachNumber}`,
    isSpamOrFake: Boolean(raw.isSpamOrFake),
    recommendedAction:
      typeof raw.recommendedAction === 'string' && raw.recommendedAction.trim()
        ? raw.recommendedAction.trim()
        : `Dispatch ${normalizedCategory} team to coach ${coachNumber} at next major halt.`,
  };
};

/**
 * Vision LLM "Before vs. After" Closure Audit.
 * Returns strict JSON: { isResolved, confidenceScore, auditNotes }
 */
const verifyResolution = async ({ beforeImageUrl = null, afterImageUrl, category, summary }) => {
  if (!afterImageUrl) {
    throw new Error('Resolution ("After") image is required for AI verification.');
  }

  const systemPrompt = `You are the RailMadad AI Quality & Compliance Vision Auditor.
Your job is to verify whether a railway staff member genuinely resolved a reported incident by inspecting the photographic evidence.
${
  beforeImageUrl
    ? 'Image 1 is the BEFORE photo uploaded by the passenger. Image 2 is the AFTER resolution photo uploaded by railway staff.'
    : 'No before photo was uploaded by the passenger. Inspect the AFTER resolution photo uploaded by railway staff against the incident description.'
}

Reject closure (set "isResolved": false) if:
- The problem shown in the BEFORE photo is still visible or unfixed in the AFTER photo.
- The AFTER photo is an unrelated scene (e.g., random floor, blank wall, selfie, dark/unreadable frame, completely different object/location that cannot demonstrate the fix).
- For Cleanliness: trash, spills, dirty toilet, or mess remain visible.
- For Electrical/Hardware: broken fixture, exposed wires, dead display/light, or damaged seat/berth remains unfixed.

Approve closure (set "isResolved": true) ONLY when the AFTER photo clearly demonstrates the reported issue has been cleaned, repaired, or resolved.

Respond strictly as a single JSON object:
{
  "isResolved": boolean,
  "confidenceScore": number between 0.0 and 1.0,
  "auditNotes": concise 1-2 sentence factual visual explanation citing what is visible in the image(s)
}`;

  const userPrompt = `Incident Category: ${category}
Incident Summary: ${summary}
Compare the provided evidence and verify genuine resolution.`;

  const images = beforeImageUrl ? [beforeImageUrl, afterImageUrl] : [afterImageUrl];

  const raw = await callMultimodalJsonLLM({
    systemPrompt,
    userPrompt,
    images,
  });

  const confidenceNum = Number(raw.confidenceScore);
  const confidenceScore = Number.isFinite(confidenceNum)
    ? Math.min(1, Math.max(0, Number(confidenceNum.toFixed(2))))
    : 0.5;

  return {
    isResolved: Boolean(raw.isResolved),
    confidenceScore,
    auditNotes:
      typeof raw.auditNotes === 'string' && raw.auditNotes.trim()
        ? raw.auditNotes.trim()
        : 'AI vision audit completed.',
  };
};

module.exports = {
  analyzeComplaint,
  verifyResolution,
};
