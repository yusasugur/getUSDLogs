import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pkg from 'pg';
import type { Request, Response } from 'express';

dotenv.config();

const { Pool } = pkg;

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const app = express();
const port = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json());

interface LatestLogsQuery {
  currency?: string;
}

interface AllLogsQuery {
  currency?: string;
  limit?: string;
}

function authMiddleware(req: Request, res: Response, next: () => void) {
  const expectedKey = process.env.API_KEY;
  const providedKey = req.header('x-api-key') || (req.query.apiKey as string | undefined);

  if (!expectedKey) {
    console.warn('API_KEY is not set, rejecting all authenticated requests.');
    return res.status(500).json({ error: 'Server API key not configured' });
  }

  if (!providedKey || providedKey !== expectedKey) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  next();
}

app.get('/health', async (req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT 1 AS ok');
    res.json({ status: 'ok', db: result.rows[0].ok });
  } catch (err) {
    console.error('Health check error:', err);
    res.status(500).json({ status: 'error' });
  }
});

// GET /logs/latest?currency=USD
app.get(
  '/logs/latest',
  authMiddleware,
  async (req: Request<object, object, object, LatestLogsQuery>, res: Response) => {
    const currency = (req.query.currency || process.env.DEFAULT_CURRENCY || 'USD').toUpperCase();

    try {
      const result = await pool.query(
        `
      SELECT id, ts, buy_price, sell_price, currency
      FROM prices
      WHERE currency = $1
      ORDER BY ts DESC
      LIMIT 1
      `,
        [currency]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'No logs found for this currency' });
      }

      res.json(result.rows[0]);
    } catch (err) {
      console.error('Error in /logs/latest:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// GET /logs?currency=USD&limit=50
app.get(
  '/logs',
  authMiddleware,
  async (req: Request<object, object, object, AllLogsQuery>, res) => {
    const currency = (req.query.currency || process.env.DEFAULT_CURRENCY || 'USD').toUpperCase();
    const limit = Math.min(Number(req.query.limit || 100), 500); // cap at 500

    try {
      const result = await pool.query(
        `
      SELECT id, ts, buy_price, sell_price, currency
      FROM prices
      WHERE currency = $1
      ORDER BY ts DESC
      LIMIT $2
      `,
        [currency, limit]
      );

      res.json(result.rows);
    } catch (err) {
      console.error('Error in /logs:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// (optional) simple root route
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'USD logs API' });
});

// Start the HTTP server
app.listen(port, () => {
  console.log(`Logs API listening on port ${port}`);
});
