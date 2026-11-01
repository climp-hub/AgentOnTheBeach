import { WebSocketServer, WebSocket } from 'ws';
import { OfficeEngine } from '../core/OfficeEngine';
import { OfficeEvent, WebSocketHelloMessage, WebSocketResyncMessage, WebSocketResumedMessage } from '../core/types';

export class OfficeWebSocketManager {
  private wss: WebSocketServer;
  private engine: OfficeEngine;
  private epoch: string;
  private currentSeq: number = 0;
  private maxReplayBufferSize: number = 500;
  private replayBuffer: Array<{ seq: number; epoch: string; message: any }> = [];

  constructor(wss: WebSocketServer, engine: OfficeEngine) {
    this.wss = wss;
    this.engine = engine;
    this.epoch = `epoch-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;

    this.setupEvents();
    this.setupConnections();
  }

  private setupConnections(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      const minRetainedSeq = this.replayBuffer.length > 0 ? this.replayBuffer[0].seq : 1;

      // Send greeting & recent events with epoch and sequence tracking
      const welcome = {
        type: 'connected',
        epoch: this.epoch,
        currentSeq: this.currentSeq,
        minRetainedSeq,
        message: 'Connected to Agent Office Real-Time Telemetry Stream',
        recentEvents: this.engine.getRecentEvents().slice(-10)
      };
      ws.send(JSON.stringify(welcome));

      ws.on('message', (message: string) => {
        try {
          const parsed = JSON.parse(message.toString());
          if (parsed.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
            return;
          }

          // Phase P: Staffroom sequence resumption handshake
          if (parsed.type === 'hello' || parsed.type === 'resume') {
            this.handleResumption(ws, parsed as WebSocketHelloMessage);
            return;
          }
        } catch (e) {
          // ignore non-json
        }
      });
    });
  }

  /**
   * Evaluates client resumption sequence and replays missed events or requests authoritative resync.
   */
  private handleResumption(ws: WebSocket, req: WebSocketHelloMessage): void {
    const resumeFrom = typeof req.resumeFrom === 'number' ? req.resumeFrom : 0;
    const clientEpoch = req.epoch;

    // 1. Detect server restart or epoch mismatch
    if (clientEpoch && clientEpoch !== this.epoch) {
      const resyncMsg: WebSocketResyncMessage = {
        type: 'resync_required',
        reason: 'epoch_mismatch',
        serverEpoch: this.epoch,
        currentSeq: this.currentSeq
      };
      ws.send(JSON.stringify(resyncMsg));
      return;
    }

    // 2. Client is already fully synchronized
    if (resumeFrom >= this.currentSeq) {
      const resumedMsg: WebSocketResumedMessage = {
        type: 'resumed',
        replayedCount: 0,
        resumedFrom: resumeFrom,
        currentSeq: this.currentSeq,
        epoch: this.epoch
      };
      ws.send(JSON.stringify(resumedMsg));
      return;
    }

    // 3. Check for buffer overflow / expired history
    const oldestAvailableSeq = this.replayBuffer.length > 0 ? this.replayBuffer[0].seq : (this.currentSeq > 0 ? this.currentSeq : 1);
    if (resumeFrom < oldestAvailableSeq - 1) {
      const resyncMsg: WebSocketResyncMessage = {
        type: 'resync_required',
        reason: 'buffer_overflow',
        oldestAvailableSeq,
        currentSeq: this.currentSeq,
        serverEpoch: this.epoch
      };
      ws.send(JSON.stringify(resyncMsg));
      return;
    }

    // 4. Replay missed sequence items in exact chronological order
    const missed = this.replayBuffer.filter(item => item.seq > resumeFrom);
    for (const item of missed) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(item.message));
      }
    }

    // 5. Send resumption confirmation
    const resumedMsg: WebSocketResumedMessage = {
      type: 'resumed',
      replayedCount: missed.length,
      resumedFrom: resumeFrom,
      currentSeq: this.currentSeq,
      epoch: this.epoch
    };
    ws.send(JSON.stringify(resumedMsg));
  }

  private setupEvents(): void {
    this.engine.onEvent((event: OfficeEvent) => {
      this.broadcastEvent(event);
    });
  }

  /**
   * Broadcast an OfficeEvent with monotonic sequence numbering and bounded buffer tracking.
   */
  public broadcastEvent(event: OfficeEvent): void {
    const seq = ++this.currentSeq;
    const message = {
      type: 'office_event',
      seq,
      epoch: this.epoch,
      payload: event
    };

    this.replayBuffer.push({ seq, epoch: this.epoch, message });
    if (this.replayBuffer.length > this.maxReplayBufferSize) {
      this.replayBuffer.shift();
    }

    const payload = JSON.stringify(message);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  /**
   * Backward-compatible broadcast helper.
   */
  public broadcast(data: any): void {
    if (data && data.type === 'office_event' && data.payload && !data.seq) {
      this.broadcastEvent(data.payload);
      return;
    }

    const payload = JSON.stringify(data);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  // Diagnostic and testing helpers
  public getEpoch(): string { return this.epoch; }
  public getCurrentSeq(): number { return this.currentSeq; }
  public getReplayBufferSize(): number { return this.replayBuffer.length; }
  public getReplayBuffer() { return [...this.replayBuffer]; }
  public resetEpochForTesting(newEpoch?: string): string {
    this.epoch = newEpoch || `epoch-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    return this.epoch;
  }
  public clearReplayBufferForTesting(): void { this.replayBuffer = []; }
  public setMaxReplayBufferSizeForTesting(size: number): void { this.maxReplayBufferSize = size; }
}
