import express from 'express';
import http from 'http';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import apiRouter from './routes';
import { authService } from './modules/auth/auth.service';
import { store } from './store/memoryStore';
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

// Tạo WebSocket Server (/ws/metrics) với kiểm tra phân quyền OPERATOR (UC8 - TC-16)
/* Old unauthenticated WebSocket setup:
const wss = new WebSocketServer({ server, path: '/ws/metrics' });
*/
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (url.pathname !== '/ws/metrics') {
    socket.destroy();
    return;
  }

  const queryToken = url.searchParams.get('token') || '';
  const authHeader = request.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = queryToken || bearerToken;

  let isOperator = false;
  if (token) {
    const session = authService.getSession(token);
    if (session.success && session.data?.user.role === 'OPERATOR') {
      isOperator = true;
    }
  }

  if (!isOperator) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

wss.on('connection', (ws) => {
  console.log('[WebSocket] Operator đã kết nối /ws/metrics');
  const state = store.getState();

  ws.send(
    JSON.stringify({
      type: 'CONNECTED',
      message: 'Kết nối thành công tới Smart E-Mobility Telemetry Stream',
    })
  );

  // Gửi dữ liệu khởi tạo ngay khi Operator kết nối (UC8)
  ws.send(
    JSON.stringify({
      type: 'METRICS_UPDATE',
      payload: {
        timestamp: new Date().toISOString(),
        hubs: state.hubs,
        alerts: state.alerts,
      },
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
