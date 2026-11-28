const API_URL = "http://127.0.0.1:8000/graph";

export interface GraphStats {
    documents: number;
    entities: number;
    relationships: number;
    top_types: { type: string; count: number }[];
}

export interface GraphData {
    nodes: any[];
    links: any[];
}

export const fetchGraphHealth = async () => {
    const response = await fetch(`${API_URL}/health`);
    if (!response.ok) throw new Error('Failed to fetch graph health');
    return await response.json();
};

export const fetchGraphStats = async (): Promise<GraphStats> => {
    const response = await fetch(`${API_URL}/stats`);
    if (!response.ok) throw new Error('Failed to fetch graph stats');
    return await response.json();
};

export const fetchSubgraph = async (limit: number = 100): Promise<GraphData> => {
    const response = await fetch(`${API_URL}/subgraph?limit=${limit}`);
    if (!response.ok) throw new Error('Failed to fetch subgraph');
    return await response.json();
};
