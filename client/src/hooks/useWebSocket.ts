import { useEffect, useRef, useState, useCallback } from 'react';
import { WebSocketMessage } from '../../../shared/types';

export function useWebSocket(url: string) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const messageHandlersRef = useRef<((message: WebSocketMessage) => void)[]>([]);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const urlRef = useRef(url);

  // Keep url ref updated
  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  const connect = useCallback(() => {
    console.log('[useWebSocket] connect() called, current state:', wsRef.current?.readyState);

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      console.log('[useWebSocket] Already connected, skipping');
      return;
    }

    console.log('[useWebSocket] Creating new WebSocket');
    const ws = new WebSocket(urlRef.current);

    // Attach event handlers OUTSIDE this function so they persist
    ws.onopen = () => {
      console.log('[WebSocket] Connected');
      setIsConnected(true);
    };

    ws.onclose = () => {
      console.log('[WebSocket] Disconnected');
      setIsConnected(false);

      // Auto-reconnect after 5 seconds
      reconnectTimeoutRef.current = setTimeout(() => {
        console.log('[WebSocket] Reconnecting...');
        connect();
      }, 5000);
    };

    ws.onerror = (error) => {
      console.error('[WebSocket] Error:', error);
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        messageHandlersRef.current.forEach(handler => handler(message));
      } catch (error) {
        console.error('[WebSocket] Failed to parse message:', error);
      }
    };

    wsRef.current = ws;
  }, []); // Remove url dependency

  const send = useCallback((message: WebSocketMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    } else {
      console.warn('[WebSocket] Cannot send - not connected');
    }
  }, []);

  const onMessage = useCallback((handler: (message: WebSocketMessage) => void) => {
    messageHandlersRef.current.push(handler);

    // Return cleanup function
    return () => {
      messageHandlersRef.current = messageHandlersRef.current.filter(h => h !== handler);
    };
  }, []);

  useEffect(() => {
    console.log('[useWebSocket] useEffect running, calling connect()');
    connect();

    return () => {
      console.log('[useWebSocket] Cleanup running');
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        console.log('[useWebSocket] Closing WebSocket');
        wsRef.current.close();
      }
    };
  }, []); // Empty array - only run once on mount

  return { isConnected, send, onMessage };
}
