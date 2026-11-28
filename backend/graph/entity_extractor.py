import json
import re
import logging
import traceback
from typing import Dict, Any
from groq import Groq
from core.config import settings

logger = logging.getLogger(__name__)
groq_client = Groq(api_key=settings.GROQ_API_KEY)

EXTRACTION_PROMPT = """\
Extract entities and relationships from the text below.

Rules:
- Return ONLY a raw JSON object. No explanation. No markdown. No code fences.
- Entities: important nouns — people, orgs, products, machines, concepts, metrics, locations, events.
- Relationships: how pairs of entities relate to each other in this text.

Required output format (valid JSON, nothing else):
{{"entities":[{{"name":"...","type":"...","aliases":[]}}],"relationships":[{{"source":"...","target":"...","type":"...","context":"..."}}]}}

Text to analyse:
{text}
"""


def _extract_json_from_text(raw: str) -> str:
    """
    Robustly extract the first JSON object from the LLM response.
    Handles markdown fences, leading/trailing prose, etc.
    """
    raw = raw.strip()

    # Strip markdown fences (```json ... ``` or ``` ... ```)
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    raw = raw.strip()

    # If it already starts with '{', use it directly
    if raw.startswith("{"):
        return raw

    # Otherwise find the first '{' ... last '}' pair
    start = raw.find("{")
    end   = raw.rfind("}")
    if start != -1 and end != -1 and end > start:
        return raw[start : end + 1]

    return raw  # return as-is and let json.loads raise a clear error


def extract_entities_and_relationships(text: str) -> Dict[str, Any]:
    empty = {"entities": [], "relationships": []}
    try:
        response = groq_client.chat.completions.create(
            model=settings.MODEL_NAME,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a JSON-only data extraction engine. "
                        "You must return ONLY a JSON object."
                    ),
                },
                {
                    "role": "user",
                    "content": EXTRACTION_PROMPT.format(text=text[:2500]),
                },
            ],
            temperature=0.0,
            max_tokens=1500,
            response_format={"type": "json_object"}
        )

        raw = response.choices[0].message.content or "{}"
        result = json.loads(raw)

        # Validate top-level keys exist and result is dict
        if not isinstance(result, dict):
            result = {}
        
        if "entities" not in result:
            result["entities"] = []
        if "relationships" not in result:
            result["relationships"] = []

        return result

    except json.JSONDecodeError as e:
        logger.error(f"Entity extraction: JSON parse error — {e}")
        return empty
    except Exception as e:
        print("====== EXTRACTION EXCEPTION ======")
        traceback.print_exc()
        print("==================================")
        logger.error(f"Entity extraction failed: {type(e).__name__} - {e}")
        return empty
