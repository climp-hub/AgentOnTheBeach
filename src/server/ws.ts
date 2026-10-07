import { WebSocketServer, WebSocket } from 'ws';
import { OfficeEngine } from '../core/OfficeEngine';
import { OfficeEvent } from '../core/types';

export class OfficeWebSocketManager {
  private wss: WebSocketServer;
  private engine: OfficeEngine;

  constructor(wss: WebSocketServer, engine: OfficeEngine) {
    this.wss = wss;
    this.engine = engine;

    this.setupEvents();
    this.setupConnections();
  }

  private setupConnections(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      // Send greeting & recent events
      const welcome = {
        type: 'connected',
        message: 'Connected to Agent Office Real-Time Telemetry Stream',
        recentEvents: this.engine.getRecentEvents().slice(-10)
      };
      ws.send(JSON.stringify(welcome));

      ws.on('message', (message: string) => {
        try {
          const parsed = JSON.parse(message.toString());
          if (parsed.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
          }
        } catch (e) {
          // ignore non-json
        }
      });
    });
  }

  private setupEvents(): void {
    this.engine.onEvent((event: OfficeEvent) => {
      this.broadcast({
        type: 'office_event',
        payload: event
      });
    });
  }

  public broadcast(data: any): void {
    const payload = JSON.stringify(data);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }
}

