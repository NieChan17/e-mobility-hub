import express from 'express';
import http from 'http';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import apiRouter from './routes';
import { startTelemetryLoop } from './simulator/telemetryLoop';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Đăng ký toàn bộ router dưới tiền tố /api
app.use('/api', apiRouter);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Tạo HTTP Server
const server = http.createServer(app);

// Tạo WebSocket Server (/ws/metrics)
const wss = new WebSocketServer({ server, path: '/ws/metrics' });

wss.on('connection', (ws) => {
  console.log('[WebSocket] Client đã kết nối /ws/metrics');

  ws.send(
    JSON.stringify({
      type: 'CONNECTED',
      message: 'Kết nối thành công tới Smart E-Mobility Telemetry Stream',
    })
  );

  ws.on('close', () => {
    console.log('[WebSocket] Client ngắt kết nối');
  });
});

// Khởi chạy Telemetry Simulator Loop 5s
startTelemetryLoop(wss);

server.listen(PORT, () => {
  console.log(`[Server] Backend đang chạy tại http://localhost:${PORT}`);
  console.log(`[Server] WebSocket sẵn sàng tại ws://localhost:${PORT}/ws/metrics`);
});
