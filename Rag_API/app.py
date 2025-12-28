# Symantic chunking 
from llama_index.core.node_parser import SemanticSplitterNodeParser
from llama_index.embeddings.huggingface import HuggingFaceEmbedding
from llama_index.core import Document, VectorStoreIndex, Settings
from llama_index.llms.ollama import Ollama
from llama_index.core.postprocessor import SimilarityPostprocessor
from sklearn.metrics.pairwise import cosine_similarity

# Settings.embed_model = HuggingFaceEmbedding(
#         model_name= 'sentence-transformers/all-MiniLM-L6-v2',
#         cache_folder='D:\HF_models'
#     )

def SemanticChunker(text: str) :
    Settings.embed_model = HuggingFaceEmbedding(
        model_name= 'sentence-transformers/all-mpnet-base-v2', #'sentence-transformers/all-MiniLM-L6-v2',
        cache_folder='D:\HF_models'
    )

    splitter = SemanticSplitterNodeParser(
        buffer_size= 1, 
        breakpoint_percentile_threshold= 35, 
        embed_model=Settings.embed_model 
    )

    document = Document(text=text)
    nodes = splitter.get_nodes_from_documents([document])
    return nodes 

def GetQueryEngine(text):
    Settings.llm = Ollama(
        model="qwen3:1.7b",  # or whatever model you have in Ollama
        request_timeout=120.0, 
        thinking= False
    )

    base_nodes = SemanticChunker(text=text)
    base_vectore_index = VectorStoreIndex(base_nodes)
    query_egnine = base_vectore_index.as_query_engine(
        similarity_top_k=3, 
        node_postprocessors=[SimilarityPostprocessor(similarity_cutoff=0.5)] # cuttoff similarity
    )# the ollama model will be applied through settings
    return query_egnine


if __name__ == '__main__': 
    context =''
    with open("./text.txt", 'r') as f: 
        context = f.read()
        print("loaded context")
    query_engine = GetQueryEngine(text= context)
    print('query_engine_ready\n')
    while True: 
        question = input("enter your question...\n")
        response = query_engine.query(question)
        print("Responce: " , str(response))
        print('------------------------')
        for n in response.source_nodes:
            print("Score : ", n.score, "\n")
            print("Content : ", n.get_content(), "\n")
            print('------------------------')
        print('=' * 50)
    
