from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from app import GetQueryEngine
from collections import defaultdict

app = FastAPI()
all_sessions = defaultdict(GetQueryEngine)

# request types
class QueryEngineData(BaseModel): 
    session_id : int
    context : str

class QueryData(BaseModel): 
    session_id : int
    query : str

# response types
class query_engine_state(BaseModel):
    status: str
    message: str
    session_id: int

class chunk_data(BaseModel): 
    chunk_id : int
    score: float
    content : str

class response(BaseModel):
    session_id: int
    query: str
    answer: str
    sources: list[chunk_data]


@app.get("/")
def root(): 
    return {"message": "RAG API made by r4m4 ;)", "status": "running"}


@app.post("/create_query_engine")  
def create_query_engine(data: QueryEngineData) -> query_engine_state: 
    if data.session_id in all_sessions:  
        return {
            "status": "exists",
            "message": f"Session {data.session_id} already has a query engine",
            "session_id": data.session_id
        }
    # Create query engine
    query_engine = GetQueryEngine(data.context)
    all_sessions[data.session_id] = query_engine
    return {
        "status": "created",
        "message": f"Query engine created for session {data.session_id}",
        "session_id": data.session_id
    }



@app.post("/response")
def generate_resoponse(query_data:QueryData) -> response: 
    if query_data.session_id in all_sessions.keys() :
        response = all_sessions[query_data.session_id].query(query_data.query)
        return {
        "session_id": query_data.session_id,
        "query": query_data.query,
        "answer": str(response),
        "sources": [
            {
                "chunk_id": i + 1,
                "score": node.score,
                "content": node.get_content()
            }
            for i, node in enumerate(response.source_nodes)
        ]
    }

    else: 
        raise HTTPException(status_code=404, detail="invalid session id!")

@app.post("/delete_query_engine")  
def delete_query_engine(session_id: QueryEngineData) -> query_engine_state: 
    if session_id in all_sessions:  
        del all_sessions[session_id]
        return {
            "status": "deleted",
            "message": f"Session {session_id} has been deleted.",
            "session_id": session_id
        }
    
    return {
        "status": "Does not exist",
        "message": f"Query engine with ID {session_id} doesn't exist",
        "session_id": session_id
    }