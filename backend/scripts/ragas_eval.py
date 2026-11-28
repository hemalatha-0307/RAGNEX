import os
import json
from datasets import Dataset
from ragas import evaluate
from ragas.metrics import (
    faithfulness,
    answer_relevancy,
    context_precision,
    context_recall,
)
from langchain_groq import ChatGroq
from langchain_community.embeddings import HuggingFaceEmbeddings

def run_evaluation(dataset_path: str):
    if not os.path.exists(dataset_path):
        print(f"Dataset {dataset_path} not found. Please create one for evaluation.")
        return
        
    with open(dataset_path, "r") as f:
        data = json.load(f)
        
    dataset = Dataset.from_list(data)
    
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        print("Please set GROQ_API_KEY for evaluation")
        return
        
    # Evaluator Models mapped for Ragas
    evaluator_llm = ChatGroq(model_name="llama-3.1-8b-instant", temperature=0)
    evaluator_embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
    
    print("Running RAGAS Evaluation...")
    result = evaluate(
        dataset=dataset,
        metrics=[
            faithfulness,
            answer_relevancy,
            context_precision,
            context_recall,
        ],
        llm=evaluator_llm,
        embeddings=evaluator_embeddings,
    )
    
    print("Evaluation Results:")
    print(result)

if __name__ == "__main__":
    # Example usage: python scripts/ragas_eval.py
    run_evaluation("test_dataset.json")
