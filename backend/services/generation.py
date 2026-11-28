from typing import List, Dict, Any
from groq import Groq
from core.config import settings

groq_client = Groq(api_key=settings.GROQ_API_KEY)

def create_prompt(query: str, contexts: List[Dict]) -> str:
    context_text = ""
    for i, ctx in enumerate(contexts):
        text = ctx.get("text", "")
        context_text += f"{text}\n\n"
        
    prompt = f"""Answer the following question using ONLY the information below. If the answer is not found, say exactly: "Not enough information".

Rules you MUST follow:
- Give a direct, natural answer as if you already know the information.
- NEVER reference any document, report, PDF, file, page, section, chapter, or source.
- NEVER use phrases like "according to", "the report states", "this document", "in the context", "as mentioned", "the first section covers", "this report covers".
- Just answer the question with the facts.

Information:
{context_text}

Question: {query}"""
    return prompt

def generate_answer(query: str, contexts: List[Dict]) -> str:
    if not contexts:
        return "Not enough information"
        
    prompt = create_prompt(query, contexts)
    
    try:
        response = groq_client.chat.completions.create(
            model=settings.MODEL_NAME,
            messages=[
                {"role": "system", "content": "You answer questions directly using only the provided information. You never mention documents, reports, files, pages, sections, or sources. You never say 'according to' or 'the report states' or similar phrases. You respond as if the facts are common knowledge."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.1,
            max_tokens=1000
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        print(f"Generation failed: {e}")
        return "Error generating response from LLM."
