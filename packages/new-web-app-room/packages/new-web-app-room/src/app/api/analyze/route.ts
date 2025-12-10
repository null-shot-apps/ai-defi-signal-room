import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';

// Types
interface PriceData {
  current: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  marketCap: number;
}

interface RSIData {
  value: number;
  signal: 'Oversold' | 'Neutral' | 'Overbought';
}

interface TrendData {
  direction: 'Bullish' | 'Bearish' | 'Neutral';
  strength: 'Strong' | 'Moderate' | 'Weak';
}

interface TradingSignal {
  action: 'BUY' | 'SELL' | 'HOLD';
  confidence: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  explanation: string;
}

interface AnalysisResult {
  token: string;
  timestamp: string;
  price: PriceData;
  technicals: {
    rsi: RSIData;
    trend: TrendData;
  };
  signal: TradingSignal;
}

// Helper: Fetch price data from CoinGecko
async function fetchPriceData(tokenId: string): Promise<PriceData | null> {
  try {
    const response = await axios.get(
      `https://api.coingecko.com/api/v3/coins/${tokenId}`,
      {
        params: {
          localization: false,
          tickers: false,
          community_data: false,
          developer_data: false,
        },
      }
    );

    const data = response.data;
    return {
      current: data.market_data.current_price.usd,
      change24h: data.market_data.price_change_percentage_24h,
      high24h: data.market_data.high_24h.usd,
      low24h: data.market_data.low_24h.usd,
      volume24h: data.market_data.total_volume.usd,
      marketCap: data.market_data.market_cap.usd,
    };
  } catch (error) {
    console.error('CoinGecko API error:', error);
    return null;
  }
}

// Helper: Calculate RSI (simplified using 24h price change)
function calculateRSI(priceChange24h: number): RSIData {
  // Simplified RSI calculation based on 24h change
  // In production, you'd use historical price data
  const normalizedChange = Math.max(-10, Math.min(10, priceChange24h));
  const rsi = 50 + (normalizedChange * 3);
  
  let signal: 'Oversold' | 'Neutral' | 'Overbought';
  if (rsi < 30) signal = 'Oversold';
  else if (rsi > 70) signal = 'Overbought';
  else signal = 'Neutral';

  return {
    value: Math.round(rsi * 10) / 10,
    signal,
  };
}

// Helper: Analyze trend
function analyzeTrend(priceData: PriceData): TrendData {
  const { change24h, current, high24h, low24h } = priceData;
  
  // Determine direction
  let direction: 'Bullish' | 'Bearish' | 'Neutral';
  if (change24h > 2) direction = 'Bullish';
  else if (change24h < -2) direction = 'Bearish';
  else direction = 'Neutral';

  // Determine strength based on price position in 24h range
  const range = high24h - low24h;
  const position = (current - low24h) / range;
  
  let strength: 'Strong' | 'Moderate' | 'Weak';
  if (Math.abs(change24h) > 5) strength = 'Strong';
  else if (Math.abs(change24h) > 2) strength = 'Moderate';
  else strength = 'Weak';

  return { direction, strength };
}

// Helper: Generate trading signal
function generateSignal(
  priceData: PriceData,
  rsi: RSIData,
  trend: TrendData
): TradingSignal {
  let action: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';
  let confidence = 50;
  let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'MEDIUM';
  let explanation = '';

  // Buy signals
  if (rsi.signal === 'Oversold' && trend.direction === 'Bullish') {
    action = 'BUY';
    confidence = 75;
    riskLevel = 'LOW';
    explanation = `Strong buy signal: RSI indicates oversold conditions (${rsi.value}) with bullish momentum (+${priceData.change24h.toFixed(2)}%). Price recovering from lows.`;
  } else if (rsi.signal === 'Oversold') {
    action = 'BUY';
    confidence = 60;
    riskLevel = 'MEDIUM';
    explanation = `Moderate buy signal: RSI oversold (${rsi.value}), but trend is ${trend.direction.toLowerCase()}. Wait for confirmation.`;
  } else if (trend.direction === 'Bullish' && trend.strength === 'Strong') {
    action = 'BUY';
    confidence = 65;
    riskLevel = 'MEDIUM';
    explanation = `Buy signal: Strong bullish trend (+${priceData.change24h.toFixed(2)}%). RSI at ${rsi.value}. Momentum is positive.`;
  }
  
  // Sell signals
  else if (rsi.signal === 'Overbought' && trend.direction === 'Bearish') {
    action = 'SELL';
    confidence = 75;
    riskLevel = 'LOW';
    explanation = `Strong sell signal: RSI overbought (${rsi.value}) with bearish momentum (${priceData.change24h.toFixed(2)}%). Take profits.`;
  } else if (rsi.signal === 'Overbought') {
    action = 'SELL';
    confidence = 60;
    riskLevel = 'MEDIUM';
    explanation = `Moderate sell signal: RSI overbought (${rsi.value}). Consider taking partial profits. Trend is ${trend.direction.toLowerCase()}.`;
  } else if (trend.direction === 'Bearish' && trend.strength === 'Strong') {
    action = 'SELL';
    confidence = 65;
    riskLevel = 'MEDIUM';
    explanation = `Sell signal: Strong bearish trend (${priceData.change24h.toFixed(2)}%). RSI at ${rsi.value}. Downward pressure.`;
  }
  
  // Hold signals
  else {
    action = 'HOLD';
    confidence = 50;
    riskLevel = 'MEDIUM';
    explanation = `Hold signal: RSI neutral (${rsi.value}), ${trend.direction.toLowerCase()} trend with ${trend.strength.toLowerCase()} strength. No clear entry/exit point. Wait for better setup.`;
  }

  return { action, confidence, riskLevel, explanation };
}

// Map common tickers to CoinGecko IDs
function mapTickerToCoinGeckoId(ticker: string): string {
  const mapping: Record<string, string> = {
    BTC: 'bitcoin',
    ETH: 'ethereum',
    SOL: 'solana',
    BNB: 'binancecoin',
    ADA: 'cardano',
    DOT: 'polkadot',
    MATIC: 'matic-network',
    AVAX: 'avalanche-2',
    LINK: 'chainlink',
    UNI: 'uniswap',
    ATOM: 'cosmos',
    XRP: 'ripple',
    DOGE: 'dogecoin',
    SHIB: 'shiba-inu',
    PEPE: 'pepe',
  };
  
  return mapping[ticker.toUpperCase()] || ticker.toLowerCase();
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const ticker = searchParams.get('ticker');

  if (!ticker) {
    return NextResponse.json(
      { error: 'Missing ticker parameter. Example: ?ticker=SOL' },
      { status: 400 }
    );
  }

  try {
    // Map ticker to CoinGecko ID
    const coinId = mapTickerToCoinGeckoId(ticker);

    // Fetch price data
    const priceData = await fetchPriceData(coinId);
    if (!priceData) {
      return NextResponse.json(
        { error: `Unable to fetch data for ${ticker}. Check ticker symbol.` },
        { status: 404 }
      );
    }

    // Calculate indicators
    const rsi = calculateRSI(priceData.change24h);
    const trend = analyzeTrend(priceData);
    const signal = generateSignal(priceData, rsi, trend);

    // Build result
    const result: AnalysisResult = {
      token: ticker.toUpperCase(),
      timestamp: new Date().toISOString(),
      price: priceData,
      technicals: {
        rsi,
        trend,
      },
      signal,
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('Analysis error:', error);
    return NextResponse.json(
      { error: 'Internal server error during analysis' },
      { status: 500 }
    );
  }
}

