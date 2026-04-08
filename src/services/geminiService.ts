import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface NewsArticle {
  headline: string;
  source: string;
  timestamp: string;
  clean_text: string;
  url?: string;
}

export interface MarketEvent {
  event_type: string;
  sector: string;
  entities: string[];
  severity: number;
}

export interface CredibilityReport {
  credibility_score: number;
  credibility_label: "Verified" | "Uncertain" | "Likely Fake";
  reason: string;
}

export interface ImpactPrediction {
  direction: "UP" | "DOWN" | "NEUTRAL";
  impact_range: string;
  time_horizon: string;
  confidence: number;
  causal_chain: string;
  scenarios: {
    best_case: string;
    worst_case: string;
    likely_case: string;
  };
}

export interface VideoInsight {
  event_id: string;
  script: string;
  key_visuals: string[];
  summary: string;
  duration_seconds: number;
}

export interface AnalysisResult {
  event: MarketEvent;
  credibility: CredibilityReport;
  impact: ImpactPrediction;
  affected_stocks: string[];
  sector_sensitivity: number;
  supply_chain_impact: string;
}

export async function generateVideoInsight(analysis: AnalysisResult): Promise<VideoInsight> {
  const prompt = `
    Generate a short video insight script (30-60 seconds) for the following market event.
    
    Event: ${analysis.event.event_type}
    Severity: ${analysis.event.severity}
    Impact: ${analysis.impact.direction} (${analysis.impact.impact_range})
    Reasoning: ${analysis.impact.causal_chain}
    
    Provide:
    1. A concise script for an AI presenter.
    2. A list of key visuals to display.
    3. A 1-sentence summary.
    4. Estimated duration in seconds.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          event_id: { type: Type.STRING },
          script: { type: Type.STRING },
          key_visuals: { type: Type.ARRAY, items: { type: Type.STRING } },
          summary: { type: Type.STRING },
          duration_seconds: { type: Type.NUMBER }
        },
        required: ["script", "key_visuals", "summary", "duration_seconds"]
      }
    }
  });

  return JSON.parse(response.text);
}

export interface StockAnalysis {
  stock: string;
  current_price: number;
  trend: "Bullish" | "Bearish" | "Neutral";
  risk_level: "Low" | "Medium" | "High";
  prediction: string;
  confidence: number;
  explanation: string;
}

export interface MarketSentiment {
  sentiment: "Bullish" | "Bearish" | "Neutral";
  score: number;
  top_trends: string[];
}

export async function analyzeNews(article: NewsArticle): Promise<AnalysisResult> {
  const prompt = `
    Analyze the following news article and provide a structured financial intelligence report.
    
    Article:
    Headline: ${article.headline}
    Source: ${article.source}
    Text: ${article.clean_text}
    
    Follow these modules:
    1. Event Detection: Type, Sector, Entities, Severity (1-10).
    2. Fake News Detection: Score (0-100), Label (Verified, Uncertain, Likely Fake), Reason.
    3. Entity Mapping: List direct and indirect companies affected.
    4. Sector Sensitivity: Assign a sensitivity score (1-10) for the involved sector.
    5. Supply Chain: Identify supply chain dependencies affected.
    6. Causal Impact: Explain the chain from event to stock impact.
    7. Impact Prediction: Direction (UP/DOWN/NEUTRAL), % Range, Time Horizon, Confidence (0-100).
    8. Scenarios: Best, Worst, and Likely cases.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          event: {
            type: Type.OBJECT,
            properties: {
              event_type: { type: Type.STRING },
              sector: { type: Type.STRING },
              entities: { type: Type.ARRAY, items: { type: Type.STRING } },
              severity: { type: Type.NUMBER }
            },
            required: ["event_type", "sector", "entities", "severity"]
          },
          credibility: {
            type: Type.OBJECT,
            properties: {
              credibility_score: { type: Type.NUMBER },
              credibility_label: { type: Type.STRING },
              reason: { type: Type.STRING }
            },
            required: ["credibility_score", "credibility_label", "reason"]
          },
          impact: {
            type: Type.OBJECT,
            properties: {
              direction: { type: Type.STRING },
              impact_range: { type: Type.STRING },
              time_horizon: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
              causal_chain: { type: Type.STRING },
              scenarios: {
                type: Type.OBJECT,
                properties: {
                  best_case: { type: Type.STRING },
                  worst_case: { type: Type.STRING },
                  likely_case: { type: Type.STRING }
                },
                required: ["best_case", "worst_case", "likely_case"]
              }
            },
            required: ["direction", "impact_range", "time_horizon", "confidence", "causal_chain", "scenarios"]
          },
          affected_stocks: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          sector_sensitivity: { type: Type.NUMBER },
          supply_chain_impact: { type: Type.STRING }
        },
        required: ["event", "credibility", "impact", "affected_stocks", "sector_sensitivity", "supply_chain_impact"]
      }
    }
  });

  return JSON.parse(response.text);
}

export interface GraphPoint {
  time: string;
  price: number;
  event?: string;
}

export interface ProjectionPoint {
  time: string;
  best_case: number;
  worst_case: number;
  likely_case: number;
}

export interface StockIntelligence {
  stock: string;
  live_price: number;
  trend: "Rising" | "Falling" | "Stable";
  one_year_analysis: {
    trend: "Uptrend" | "Downtrend" | "Sideways";
    volatility: "Low" | "Medium" | "High";
    key_events: string[];
    graph_data: GraphPoint[];
  };
  market_sentiment: "Bullish" | "Bearish" | "Neutral";
  future_impact: {
    short_term: string;
    medium_term: string;
    projection_graph: ProjectionPoint[];
  };
  risk_level: "Low" | "Medium" | "High";
  prediction: "UP" | "DOWN" | "NEUTRAL";
  confidence: number;
  explanation: string;
}

export async function getStockIntelligence(symbol: string): Promise<StockIntelligence> {
  const prompt = `
    Perform a deep-dive financial intelligence analysis for the stock: ${symbol}.
    
    Follow these steps:
    1. REAL-TIME DATA: Provide current price and trend.
    2. ONE-YEAR HISTORICAL ANALYSIS: Identify 1-year trend, volatility, and key turning points.
       - GENERATE GRAPH DATA: Provide 12 monthly data points (Time, Price). Include major peaks/drops as events in the data points.
    3. MARKET SENTIMENT: Analyze recent news for this specific stock and classify sentiment.
    4. FUTURE IMPACT: Identify ongoing global events and simulate short-term and medium-term impact.
       - GENERATE PROJECTION GRAPH: Provide 5 future data points (Time, Best Case, Worst Case, Likely Case).
    5. RISK EVALUATION: Assign a risk level (Low/Medium/High).
    6. FINAL PREDICTION: Direction (UP/DOWN/NEUTRAL), expected % range, and confidence score.
    7. EXPLANATION: Provide a clear, simple reasoning.
    
    Return the result in the following structured JSON format:
    {
      "stock": "${symbol}",
      "live_price": number,
      "trend": "Rising" | "Falling" | "Stable",
      "one_year_analysis": {
        "trend": "Uptrend" | "Downtrend" | "Sideways",
        "volatility": "Low" | "Medium" | "High",
        "key_events": ["event 1", "event 2"],
        "graph_data": [{"time": "Jan", "price": 150, "event": "Peak"}, ...]
      },
      "market_sentiment": "Bullish" | "Bearish" | "Neutral",
      "future_impact": {
        "short_term": "string",
        "medium_term": "string",
        "projection_graph": [{"time": "Week 1", "best_case": 160, "worst_case": 140, "likely_case": 155}, ...]
      },
      "risk_level": "Low" | "Medium" | "High",
      "prediction": "UP" | "DOWN" | "NEUTRAL",
      "confidence": number,
      "explanation": "string"
    }
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          stock: { type: Type.STRING },
          live_price: { type: Type.NUMBER },
          trend: { type: Type.STRING, enum: ["Rising", "Falling", "Stable"] },
          one_year_analysis: {
            type: Type.OBJECT,
            properties: {
              trend: { type: Type.STRING, enum: ["Uptrend", "Downtrend", "Sideways"] },
              volatility: { type: Type.STRING, enum: ["Low", "Medium", "High"] },
              key_events: { type: Type.ARRAY, items: { type: Type.STRING } },
              graph_data: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    time: { type: Type.STRING },
                    price: { type: Type.NUMBER },
                    event: { type: Type.STRING }
                  },
                  required: ["time", "price"]
                }
              }
            },
            required: ["trend", "volatility", "key_events", "graph_data"]
          },
          market_sentiment: { type: Type.STRING, enum: ["Bullish", "Bearish", "Neutral"] },
          future_impact: {
            type: Type.OBJECT,
            properties: {
              short_term: { type: Type.STRING },
              medium_term: { type: Type.STRING },
              projection_graph: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    time: { type: Type.STRING },
                    best_case: { type: Type.NUMBER },
                    worst_case: { type: Type.NUMBER },
                    likely_case: { type: Type.NUMBER }
                  },
                  required: ["time", "best_case", "worst_case", "likely_case"]
                }
              }
            },
            required: ["short_term", "medium_term", "projection_graph"]
          },
          risk_level: { type: Type.STRING, enum: ["Low", "Medium", "High"] },
          prediction: { type: Type.STRING, enum: ["UP", "DOWN", "NEUTRAL"] },
          confidence: { type: Type.NUMBER },
          explanation: { type: Type.STRING }
        },
        required: ["stock", "live_price", "trend", "one_year_analysis", "market_sentiment", "future_impact", "risk_level", "prediction", "confidence", "explanation"]
      }
    }
  });

  return JSON.parse(response.text);
}

export async function aggregateMarketSentiment(newsArticles: NewsArticle[]): Promise<MarketSentiment> {
  const newsContext = newsArticles.map(a => a.headline).join("\n");
  const prompt = `
    Based on the following news headlines, aggregate the global market sentiment.
    Headlines:
    ${newsContext}
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sentiment: { type: Type.STRING, enum: ["Bullish", "Bearish", "Neutral"] },
          score: { type: Type.NUMBER, description: "Sentiment score from -100 to 100" },
          top_trends: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ["sentiment", "score", "top_trends"]
      }
    }
  });

  return JSON.parse(response.text);
}
