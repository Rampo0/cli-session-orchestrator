import { useEffect, useRef, useState, useCallback } from "react";
import { WebSocketMessage } from "../../../shared/types";

export function useWebSocket(url: string) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const messageHandlersRef = useRef<((message: WebSocketMessage) => void)[]>(
    [],
  );
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const ws = new WebSocket(url);

    ws.onopen = () => {
      console.log("[WebSocket] Connected");
      setIsConnected(true);
    };

    ws.onclose = () => {
      console.log("[WebSocket] Disconnected");
      setIsConnected(false);

      // Auto-reconnect after 5 seconds
      reconnectTimeoutRef.current = setTimeout(() => {
        console.log("[WebSocket] Reconnecting...");
        connect();
      }, 5000);
    };

    ws.onerror = (error: Event) => {
      console.error("[WebSocket] Error:", error);
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        messageHandlersRef.current.forEach((handler) => handler(message));
      } catch (error) {
        console.error("[WebSocket] Failed to parse message:", error);
      }
    };

    wsRef.current = ws;
  }, [url]);

  const send = useCallback((message: WebSocketMessage) => {
    console.log("[send] Function called with message:", message.type);
    console.log("[send] WebSocket readyState:", wsRef.current?.readyState);
    console.log("[send] WebSocket.OPEN constant:", WebSocket.OPEN);
    console.log("[send] Is connected?", wsRef.current?.readyState === WebSocket.OPEN);

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        const jsonMessage = JSON.stringify(message);
        console.log("[send] Sending JSON:", jsonMessage);
        wsRef.current.send(jsonMessage);
        console.log("[send] Message sent successfully");
      } catch (error) {
        console.error("[send] Error sending message:", error);
        throw error;
      }
    } else {
      const warning = `[WebSocket] Cannot send - not connected (readyState: ${wsRef.current?.readyState})`;
      console.warn(warning);
    }
  }, []);

  const onMessage = useCallback(
    (handler: (message: WebSocketMessage) => void) => {
      messageHandlersRef.current.push(handler);

      // Return cleanup function
      return () => {
        messageHandlersRef.current = messageHandlersRef.current.filter(
          (h) => h !== handler,
        );
      };
    },
    [],
  );

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { isConnected, send, onMessage };
}
